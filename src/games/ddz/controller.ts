import type { AudioEngine } from '../../shared/ui/audio';
import { appendLog } from '../../shared/ui/format';
import { Stats } from '../../shared/ui/stats';
import { mustEl as el } from '../../shared/ui/dom';
import { cryptoRandom, DdzGame, type DdzCard, type DdzState, rivalOfSeq, shuffle } from './game';
import { type Move, getMoveType, moveEquals } from './rules';
import { DouzeroEngine } from './douzero';
import { aiBid, bidScore, type DecisionTrace, heuristicMove, heuristicMoveWithTrace } from './heuristic';
import { TeaTable, ranks, suits } from './scene';
import { Actors, cast, types } from './actors';
import { gestures } from './gestures';
import { cardLabel, evaluateSettlement, type SettlementSummary } from './settlement';
import { TeaBreak } from './tea-break';

export class DoudizhuController {
  private game = new DdzGame();
  private engine = new DouzeroEngine();
  private auto = true;
  private engineState = '载入中';
  private scene = new TeaTable(el<HTMLCanvasElement>('ddz-hand'));
  private actors = new Actors();
  private drama: TeaBreak;
  private menu = el<HTMLDialogElement>('ddz-settings');
  private selected = new Set<number>();
  private hints: Move[] = [];
  private cursor = 0;
  private timer = 0;
  private noticeTimer = 0;
  private generation = 0;
  private active = false;
  private music = false;
  private resetGesture: () => void;
  private pair = [0, 1];
  private get ready() {
    return this.active && !this.menu.open && this.game.playing && this.game.turn === 0;
  }
  constructor(private audio: AudioEngine) {
    this.drama = new TeaBreak(this.actors, audio);
    this.resetGesture = gestures(el('ddz-hand'), this.scene, {
      ready: () => this.ready,
      indices: this.selected,
      update: () => this.selection(),
      play: () => this.play(),
      pass: () => this.play(true),
      hint: () => this.hint(),
      group: (i) => {
        const hand = this.game.hands[0];
        this.selected.clear();
        hand.forEach((c, j) => {
          if (c.code === hand[i].code) this.selected.add(j);
        });
        this.selection();
      },
    });
    for (const btn of document.querySelectorAll<HTMLButtonElement>('#ddz-bidbar button')) {
      btn.onclick = () => {
        if (!this.game.bidTurn && this.game.phase === 'bid') this.bid(+btn.dataset.bid!);
      };
    }
    el('ddz-play').onclick = () => this.play();
    el('ddz-pass').onclick = () => this.play(true);
    el('ddz-hint').onclick = () => this.hint();
    el('ddz-new').onclick = () => {
      this.newGame();
      this.menu.close();
    };
    el('ddz-menu').onclick = () => {
      this.stop();
      this.drama.interrupt();
      this.menu.showModal();
    };
    el('ddz-close').onclick = () => this.menu.close();
    this.menu.onclose = () => this.advance();
    el('ddz-full').onclick = async () => {
      const table = el('ddz-table');
      try {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
        } else {
          await table.requestFullscreen({ navigationUI: 'hide' });
          try {
            await (screen.orientation as { lock?: (o: string) => Promise<void> } | undefined)?.lock?.('landscape');
          } catch {}
        }
      } catch {
        this.notice('浏览器不支持全屏，请使用横屏模式');
      }
      const rotated = table.classList.contains('rotated') && window.innerHeight > window.innerWidth;
      table.classList.toggle('rotated', rotated);
      this.scene.setRotated(rotated);
    };
    el('ddz-landscape').onclick = () => this.enterLandscape();
    window.addEventListener('resize', () => {
      const table = el('ddz-table');
      if (table.classList.contains('rotated') && window.innerWidth > window.innerHeight) {
        table.classList.remove('rotated');
        this.scene.setRotated(false);
      }
    });
    el('ddz-sound').onclick = () => {
      audio.enabled = !audio.enabled;
      el('ddz-sound').textContent = audio.enabled ? '音效开' : '音效关';
      el('ddz-sound').classList.toggle('on', audio.enabled);
    };
    el('ddz-music').onclick = () => {
      this.music = !this.music;
      if (this.music) audio.startDdzBgm();
      else audio.stopDdzBgm();
      el('ddz-music').setAttribute('aria-pressed', String(this.music));
    };
    for (const b of document.querySelectorAll<HTMLButtonElement>('#ddz-engine [data-v]')) {
      b.onclick = () => {
        this.auto = b.dataset.v === 'auto';
        for (const other of document.querySelectorAll('#ddz-engine [data-v]')) other.classList.toggle('on', other === b);
        this.status();
      };
    }
    cast.forEach((name, id) => {
      const button = document.createElement('button');
      button.textContent = name;
      const icon = document.createElement('i');
      this.actors.portrait(icon, id);
      button.prepend(icon);
      button.onclick = () => {
        if (this.drama.keepPlayers) return;
        if (this.pair.includes(id)) this.pair.reverse();
        else this.pair = [this.pair[1], id];
        this.seats();
      };
      el('ddz-cast').append(button);
    });
    this.status();
    this.newGame();
    this.engine
      .warmUp((loaded, total) => {
        this.engineState = `加载 ${Math.round((100 * loaded) / total)}%`;
        this.status();
      })
      .then((ok) => {
        this.engineState = ok ? '就绪' : '加载失败';
        if (ok) console.info('[DDZ AI] DouZero 模型就绪（landlord / landlord_up / landlord_down）');
        else console.warn('[DDZ AI] DouZero 加载失败，将使用内置牌理:', this.engine.error());
        this.status();
      });
  }
  private status() {
    el('ddz-engine-note').textContent =
      `DouZero ${this.engineState} · 当前使用${this.auto && this.engine.ready() ? '神经网络' : '内置牌理'}。点名字换人，点已入座的牌友交换左右。`;
  }
  private seats() {
    this.actors.set(2, this.pair[0]);
    this.actors.set(1, this.pair[1]);
    this.drama.warmCast();
    Array.from(el('ddz-cast').children).forEach((button, id) => button.classList.toggle('on', this.pair.includes(id)));
    this.labels();
  }
  enter() {
    this.active = true;
    this.scene.setActive(true);
    this.advance();
  }
  leave() {
    this.active = false;
    this.drama.stop();
    this.stop();
    this.scene.setActive(false);
    this.scene.setRotated(false);
    el('ddz-table').classList.remove('rotated');
    try {
      (screen.orientation as { unlock?: () => void } | undefined)?.unlock?.();
    } catch {}
    this.menu.close();
    if (document.fullscreenElement === el('ddz-table')) document.exitFullscreen().catch(() => {});
  }
  private async enterLandscape() {
    const table = el('ddz-table');
    const sync = () => {
      const stillPortrait = window.innerHeight > window.innerWidth;
      table.classList.toggle('rotated', stillPortrait);
      this.scene.setRotated(stillPortrait);
    };
    const race = (fn: () => unknown) =>
      new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 350);
        try {
          Promise.resolve(fn())
            .catch(() => {})
            .finally(() => {
              clearTimeout(timer);
              resolve();
            });
        } catch {
          clearTimeout(timer);
          resolve();
        }
      });
    // 先立即切换为虚拟横屏，避免部分浏览器全屏或锁屏 Promise 挂起时无响应；若系统进入真横屏会自动复原。
    sync();
    if (!document.fullscreenElement && table.requestFullscreen) {
      await race(() => table.requestFullscreen({ navigationUI: 'hide' }));
    }
    const orientation = screen.orientation as { lock?: (o: string) => Promise<void> } | undefined;
    const lock = orientation?.lock;
    if (lock) {
      await race(() => lock.call(orientation, 'landscape'));
    }
    await new Promise((r) => requestAnimationFrame(r));
    sync();
  }
  private stop() {
    this.drama.stopIdle();
    clearTimeout(this.timer);
    this.generation++;
    this.resetGesture();
  }
  private newGame() {
    this.stop();
    this.actors.reset();
    this.game = new DdzGame();
    el('ddz-log').replaceChildren();
    el('ddz-result').hidden = true;
    el('ddz-notice').textContent = '';
    this.seats();
    this.drama.newRound();
    for (const b of document.querySelectorAll<HTMLButtonElement>('#ddz-cast button')) b.disabled = false;
    this.deal();
    this.advance();
  }
  private deal() {
    this.clear();
    this.scene.setHand(this.game.hands[0], true);
    el('ddz-move').textContent = '';
    el('ddz-bottom').innerHTML = '<i class="back">✥</i>'.repeat(3);
    this.log('新一局 · 发牌完毕');
  }
  private log(text: string) {
    appendLog(el('ddz-log'), text);
  }
  private notice(msg: string) {
    clearTimeout(this.noticeTimer);
    el('ddz-notice').textContent = msg;
    this.noticeTimer = window.setTimeout(() => (el('ddz-notice').textContent = ''), 1600);
  }
  private get turn() {
    return this.game.phase === 'bid' ? this.game.bidTurn : this.game.turn;
  }
  private labels() {
    const g = this.game;
    for (const seat of [0, 1, 2]) {
      const badge = el(`ddz-seat-${seat}`);
      const bid = g.bids.find((b) => b.seat === seat);
      const role = g.phase === 'bid' ? (bid ? (bid.value ? `${bid.value} 分` : '不叫') : '') : seat === g.landlordSeat ? '地主' : '农民';
      badge.innerHTML = `${this.actors.name(seat) + (role ? `<em class="${role === '地主' ? 'land' : ''}">${role}</em>` : '')}<b>${g.hands[seat].length}</b>`;
      badge.classList.toggle('active', this.turn === seat && g.phase !== 'over');
    }
    el('ddz-points').textContent = `底分 ${g.highestBid || '–'}　倍数 ×${g.result?.multiplier ?? 2 ** g.bombNum}`;
  }
  private advance(delay = 1050) {
    if (!this.active || this.menu.open) return;
    this.stop();
    this.labels();
    const g = this.game,
      seat = this.turn,
      bidding = g.phase === 'bid';
    el('ddz-table').classList.toggle('long', g.rivalMove().length > 10);
    el('ddz-bidbar').hidden = !bidding || seat !== 0;
    el('ddz-actions').hidden = !this.ready;
    el<HTMLButtonElement>('ddz-pass').disabled = !g.canPass(0);
    for (const b of document.querySelectorAll<HTMLButtonElement>('#ddz-bidbar button')) {
      const value = +b.dataset.bid!;
      b.disabled = value > 0 && value <= g.highestBid;
    }
    el('ddz-turn').hidden = g.phase === 'over';
    if (g.phase === 'over') return;
    if (!seat) this.drama.wait();
    el('ddz-turn').textContent = seat
      ? this.actors.name(seat) + (bidding ? ' 正在叫分…' : ' 正在思考…')
      : bidding
        ? '请叫分'
        : g.canPass(0)
          ? '轮到你压牌'
          : '轮到你出牌';
    if (seat) {
      const generation = this.generation;
      this.timer = window.setTimeout(async () => {
        if (bidding) {
          const hand = g.hands[seat];
          const bidVal = aiBid(hand, g.highestBid, cryptoRandom);
          const handText = [...hand]
            .reverse()
            .map((c) => (c.suit < 0 ? (ranks[c.code] ?? c.code) : `${suits[c.suit]}${ranks[c.code] ?? c.code}`))
            .join(' ');
          console.log(
            `[DDZ AI 叫分] ${this.actors.name(seat)}(座${seat}) | 手牌(${hand.length}张): ${handText} | 建议叫分=${bidScore(hand)}分 | 当前最高=${g.highestBid} → ${bidVal ? `${bidVal} 分` : '不叫'}`,
          );
          this.bid(bidVal);
          return;
        }
        const state = g.snapshot(seat);
        let move: Move;
        let trace: DecisionTrace;
        if (this.auto && this.engine.ready()) {
          try {
            const res = await this.engine.decide(state, seat);
            move = res.move;
            trace = res.trace ?? {
              engine: 'douzero',
              reason: 'DouZero',
              handTurns: 0,
              handControls: 0,
              passStreak: 0,
              candidates: [{ move, rawQ: res.q, score: res.q }],
              totalLegal: 0,
              ms: res.ms,
            };
          } catch (err) {
            console.warn('[DDZ AI] DouZero 推理异常，回退内置牌理:', err);
            const fallback = heuristicMoveWithTrace(state, seat);
            move = fallback.move;
            trace = fallback.trace;
          }
        } else {
          const res = heuristicMoveWithTrace(state, seat);
          move = res.move;
          trace = res.trace;
        }
        if (generation !== this.generation) return;
        const legal = g.legalMoves(seat);
        if (!legal.some((m) => moveEquals(m, move))) move = legal[0];
        this.logThink(seat, state, move, trace);
        this.commit(seat, this.match(move, seat));
      }, delay);
    }
  }
  private bid(value: number) {
    const g = this.game,
      seat = g.bidTurn;
    const done = g.bid(seat, value);
    const msg = value ? `${value} 分` : '不叫';
    this.log(`${this.actors.name(seat)} · ${msg}`);
    this.actors.say(seat, msg);
    if (seat) this.drama.callout(seat, value ? (`bid${value}` as 'bid1' | 'bid2' | 'bid3') : 'nobid');
    this.audio.move();
    if (done && g.playing) {
      this.log(`${this.actors.name(g.landlordSeat)} 成为地主`);
      el('ddz-bottom').innerHTML = g.bottom
        .map(
          ({ code, suit }) =>
            `<i class="${suit === 1 || suit === 3 || code === 30 ? 'red' : ''}">${ranks[code] ?? code}<br>${suits[suit] ?? ''}</i>`,
        )
        .join('');
      this.scene.setHand(g.hands[0]);
    } else if (done) {
      this.notice('都不叫，重新发牌');
      this.deal();
    }
    this.advance();
  }
  private clear() {
    this.resetGesture();
    this.selected.clear();
    this.hints = [];
    this.cursor = 0;
  }
  private selection() {
    this.drama.wait();
    this.scene.select(this.selected);
    this.audio.select();
  }
  private match(move: Move, seat: number) {
    const rest = [...move];
    return this.game.hands[seat].filter((c) => {
      const i = rest.indexOf(c.code);
      if (i < 0) return false;
      rest.splice(i, 1);
      return true;
    });
  }
  private hint() {
    if (!this.ready) return;
    this.drama.wait();
    if (!this.hints.length) {
      const legal = this.game.legalMoves(0).filter((m) => m.length);
      if (!legal.length) {
        this.notice('没有能压上的牌');
        return;
      }
      const first = heuristicMove(this.game.snapshot(0), 0);
      this.hints = first.length ? [first, ...legal.filter((m) => !moveEquals(m, first))] : legal;
    }
    const cards = this.match(this.hints[this.cursor++ % this.hints.length], 0);
    this.selected.clear();
    for (const c of cards) this.selected.add(this.game.hands[0].indexOf(c));
    this.scene.select(this.selected);
    this.audio.hint();
  }
  private play(pass = false) {
    if (!this.ready) return;
    this.drama.wait();
    if (!pass && !this.selected.size) {
      this.notice('请先选择手牌');
      return;
    }
    this.commit(0, pass ? [] : this.game.hands[0].filter((_, i) => this.selected.has(i)));
  }
  private commit(seat: number, cards: DdzCard[]) {
    const g = this.game;
    const err = cards.length ? g.play(seat, cards) : g.pass(seat);
    if (err) {
      if (seat) {
        this.notice(err);
        this.log(err);
        return;
      }
      this.audio.bad();
      this.notice(err);
      return;
    }
    this.clear();
    this.drama.stopIdle();
    el('ddz-notice').textContent = '';
    const codes = cards.map((c) => c.code);
    const type = getMoveType(codes).type;
    this.log(`${this.actors.name(seat)} · ${types[type]} ${codes.map((c) => ranks[c] ?? c).join(' ')}`);
    this.scene.show(seat, cards, type);
    if (!seat) this.scene.setHand(g.hands[0]);
    const sweepBet = !!g.result && seat === 0 && cards.length > 7;
    if (!sweepBet) this.actors.act(seat, type, g.hands[seat].length);
    if (cards.length) el('ddz-move').textContent = `${this.actors.name(seat)} · ${types[type]}`;
    else if (!g.rivalMove().length) {
      el('ddz-move').textContent = '';
      this.scene.show(-1, [], 0);
    }
    if (sweepBet) this.audio.hint();
    else if (type === 4 || type === 5) this.audio.capture();
    else if (type) this.audio.move();
    else this.audio.undo();
    this.advance(type === 4 || type === 5 || type >= 8 ? 1650 : 1050);
    if (seat) {
      if (!type) this.drama.callout(seat, 'pass');
      else if (g.hands[seat].length === 1) this.drama.callout(seat, 'left1');
      else if (g.hands[seat].length === 2) this.drama.callout(seat, 'left2');
    }
    this.drama.afterMove(g, seat, codes, type);
    if (g.result) {
      this.drama.interrupt();
      Stats.add(g.result.deltas[0] > 0);
      const summary = evaluateSettlement(g, seat, codes, (s) => this.actors.name(s));
      if (summary.badges.length > 0) {
        const tagText = summary.badges.map((b) => b.label).join(' · ');
        this.log(`特殊结算 · ${tagText}`);
        console.info('[DDZ 特殊结算]', {
          headline: summary.headline,
          cinematic: summary.cinematic,
          badges: summary.badges,
        });
      }
      if (summary.cinematic) {
        this.scene.closeup(el('ddz-closeup'));
        if (summary.cinematic === 'sweep') {
          for (const b of document.querySelectorAll<HTMLButtonElement>('#ddz-cast button')) b.disabled = true;
        }
        this.drama.specialEnd(g, summary, seat, cards.length, () => this.finish(summary, true));
      } else this.finish(summary, false);
    }
  }
  private logThink(seat: number, state: DdzState, move: Move, trace: DecisionTrace) {
    const fmt = (codes: number[]) => (codes.length ? codes.map((c) => ranks[c] ?? String(c)).join(' ') : '不出');
    const roleCn = seat === state.landlordSeat ? '地主' : '农民';
    const rival = rivalOfSeq(state.actionSeq);
    const rivalStr = rival.length ? `${types[getMoveType(rival).type]}(${fmt(rival)})` : '自由领出';
    const chosenStr = move.length ? `${types[getMoveType(move).type]}(${fmt(move)})` : '不出';
    const engineLabel = trace.engine === 'douzero' ? 'DouZero' : '内置牌理';
    const msPart = trace.ms !== undefined ? ` (${trace.ms.toFixed(1)}ms)` : '';
    console.groupCollapsed(
      `[DDZ AI 思考] ${this.actors.name(seat)}(座${seat}/${roleCn}) | ${engineLabel} | ${rivalStr} → ${chosenStr} | ${trace.reason}${msPart}`,
    );
    console.log(
      `手牌(${state.myHand.length}张): ${fmt([...state.myHand].reverse())} | 余牌: 你=${state.handCounts[0]} 右=${state.handCounts[1]} 左=${state.handCounts[2]}`,
    );
    console.log(
      `残局估值: 预估${trace.handTurns}手 | 控牌=${trace.handControls.toFixed(2)} | 连让敌方=${trace.passStreak}次 | 合法走法=${trace.totalLegal}个`,
    );
    if (trace.candidates.length > 0) {
      const summary = trace.candidates
        .map((c) => {
          const mv = c.move.length ? fmt(c.move) : '不出';
          return c.rawQ !== undefined ? `${mv}[Q=${c.rawQ.toFixed(3)}, 综合=${c.score.toFixed(3)}]` : `${mv}[分=${c.score.toFixed(2)}]`;
        })
        .join(' | ');
      console.log(`Top 候选: ${summary}`);
    }
    console.groupEnd();
  }
  private finish(summary?: SettlementSummary, afterCg = false) {
    const r = this.game.result!;
    const win = r.deltas[0] > 0;
    for (const seat of [1, 2]) {
      if (this.drama.isEating(seat)) continue;
      if (r.deltas[seat] < 0) this.actors.shock(seat, true);
      else this.drama.celebrate(seat);
    }
    if (win) this.audio.win();
    else this.audio.lose();
    for (const seat of [2, 1]) {
      const cards = [...this.game.hands[seat]].reverse();
      this.log(`${this.actors.name(seat)} 亮牌 · ${cards.length ? cards.map(cardLabel).join(' ') : '已出完'}`);
    }
    const revealRows = [2, 1]
      .map((seat) => {
        const cards = [...this.game.hands[seat]].reverse();
        const role = seat === r.landlordSeat ? '地主' : '农民';
        const cardsHtml = cards.length
          ? `<div class="ddz-mini-cards">${cards
              .map((c) => {
                const red = c.suit === 1 || c.suit === 3 || c.code === 30 ? ' red' : '';
                return `<span class="ddz-mini-card${red}">${cardLabel(c)}</span>`;
              })
              .join('')}</div>`
          : '<span class="ddz-reveal-empty">已出完</span>';
        return `<div class="ddz-reveal-row"><div class="ddz-reveal-head"><span>${this.actors.name(seat)}<em class="${role === '地主' ? 'land' : ''}">${role}</em></span><b>${cards.length ? `剩 ${cards.length} 张` : '头游'}</b></div>${cardsHtml}</div>`;
      })
      .join('');
    const badgesHtml = summary?.badges.length
      ? `<div class="ddz-special-badges">${summary.badges
          .map((b) => `<span class="ddz-badge ${b.tone}" title="${b.detail}">${b.label}</span>`)
          .join('')}</div>${summary.flavor ? `<div class="ddz-flavor">${summary.flavor}</div>` : ''}`
      : '';
    const titleText = summary?.headline ?? (win ? '你赢了' : '惜败');
    const banner = el('ddz-result');
    banner.innerHTML =
      `<strong>${titleText}　${win ? '+' : ''}${r.deltas[0]} 分</strong>` +
      badgesHtml +
      (r.winnerSide === 'landlord' ? '地主' : '农民') +
      '胜 · 底分 ' +
      r.baseScore +
      ' × ' +
      r.multiplier +
      (r.spring ? ' · 春天' : r.antiSpring ? ' · 反春' : '') +
      '<br>' +
      r.deltas.map((v, i) => this.actors.name(i) + (v > 0 ? ' +' : ' ') + v).join('　') +
      `<div class="ddz-reveal">${revealRows}</div>` +
      '<button class="primary">再来一局</button>';
    banner.querySelector('button')!.onclick = () => {
      if (!this.drama.keepPlayers) this.pair = shuffle(cast.map((_, i) => i)).slice(0, 2);
      this.newGame();
    };
    banner.hidden = false;
    banner.animate(
      [
        { opacity: 0, scale: 0.7 },
        { opacity: 1, scale: 1 },
      ],
      { delay: afterCg ? 120 : 900, duration: 350, fill: 'backwards' },
    );
  }
}
