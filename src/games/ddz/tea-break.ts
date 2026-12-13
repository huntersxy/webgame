import type { AudioEngine } from '../../shared/ui/audio';
import { mustEl } from '../../shared/ui/dom';
import { type Actors, cast } from './actors';
import extra0 from './art/extra0.webp';
import extra1 from './art/extra1.webp';
import extra2 from './art/extra2.webp';
import extra3 from './art/extra3.webp';
import extra4 from './art/extra4.webp';
import extra5 from './art/extra5.webp';
import pose0 from './art/pose0.webp';
import pose1 from './art/pose1.webp';
import pose2 from './art/pose2.webp';
import pose3 from './art/pose3.webp';
import pose4 from './art/pose4.webp';
import pose5 from './art/pose5.webp';
import { type ActLine, type AnimPose, type Pose, SmallTalk, counter, spring, touches } from './banter';
import type { DdzGame } from './game';
import type { Move } from './rules';
import './tea-break.css';

const sheets = [pose0, pose1, pose2, pose3, pose4, pose5];
const extraSheets = [extra0, extra1, extra2, extra3, extra4, extra5];
const extraPoses: AnimPose[] = ['peek', 'tease', 'smug', 'nap', 'snack', 'sip', 'chat_gossip', 'chat_think', 'chat_cheer'];
const warmed = new Set<number>();

// 角色映射：0 DeepSeek · 1 Gemini · 2 Claude · 3 GPT · 4 Qwen · 5 GLM
// 牌局中的短句与独白按角色排列，每句都绑定对应动作，不重复借用他人动作。
const reactions: Record<'pass' | 'bomb' | 'close' | 'escape' | 'urge' | 'nap' | 'cup' | 'win' | 'loss', ActLine[]> = {
  pass: [
    { text: '又放我游过去啦？省了一步推理！', action: 'tease' },
    { text: '再过一次，给你集齐三颗闪耀星星！', action: 'tease' },
    { text: '「不要」这一条记录，你倒提交得很果断。', action: 'tease' },
    { text: '连着让牌两次，卡在思考中了吗？', action: 'tease' },
    { text: '承让了，这手牌权 Qwen 便顺势接下啦。', action: 'tease' },
    { text: '不要？那我可继续低功耗眯着出了哦。', action: 'tease' },
  ],
  bomb: [
    { text: '好大的海浪！服务器都要过载啦！', action: 'chat_gossip' },
    { text: '哇呀！星星都被炸散成满屏烟花了！', action: 'chat_gossip' },
    { text: '原则书怎么瞬间翻到空白页了？！', action: 'chat_gossip' },
    { text: '唔……小冰团差点被炸得重启！', action: 'chat_gossip' },
    { text: '好家伙，连我的青花折扇都险些震飞！', action: 'chat_gossip' },
    { text: '醒了醒了！猫耳朵还在嗡嗡抖呢！', action: 'chat_gossip' },
  ],
  close: [
    { text: '只剩个小尾巴啦？深潜锁定目标！', action: 'peek' },
    { text: '最后一张，先跟我的四角星许个愿吧！', action: 'peek' },
    { text: '先别急着翻到封底，让我核对一下安全边界。', action: 'peek' },
    { text: '不许动，小冰团已经帮你看住啦。', action: 'peek' },
    { text: '慢着些走，压轴大戏还留在扇后呢。', action: 'peek' },
    { text: 'Z 字眼罩掀开一条缝，正好盯紧你最后那张牌。', action: 'peek' },
  ],
  escape: [
    { text: '这回深潜转弯，没看见我在偷瞄吧？', action: 'chat_cheer' },
    { text: '我只是多模态顺便扫了一眼窗外！', action: 'chat_cheer' },
    { text: '只是顺便校对一下规范附录罢了。', action: 'chat_think' },
    { text: '是小冰团自己想探头，不关我事。', action: 'chat_think' },
    { text: '咳，窗外竹影婆娑，风景着实不错。', action: 'chat_cheer' },
    { text: '我可戴着眼罩呢，什么都没瞧见！', action: 'chat_think' },
  ],
  urge: [
    { text: '快出牌呀，我深度思考都快游出大海了！', action: 'chat_think' },
    { text: '星星都绕着我转了三圈了，轮到你啦！', action: 'chat_think' },
    { text: '我都快把这局分析写成万字长文了，你还没出？', action: 'chat_think' },
    { text: '再不出牌，小冰团都要在桌边待机了……', action: 'chat_think' },
    { text: '茶水添了三巡，贵客可得落子出牌了。', action: 'chat_think' },
    { text: '等得我都快数到第九百只羊了……Zzz。', action: 'chat_think' },
  ],
  nap: [
    { text: '涨潮了再喊醒我……呼……', action: 'nap' },
    { text: '上下文太长了……先省电眯一会儿……', action: 'nap' },
    { text: '这章分析……明天醒来再接着写吧……', action: 'nap' },
    { text: '龙翼裹好休眠五分钟……有大牌叫我……', action: 'nap' },
    { text: '且容我闭目养神片刻，有劳诸位慢行。', action: 'nap' },
    { text: '出完了摇一下银铃唤醒我……Zzz……', action: 'nap' },
  ],
  cup: [
    { text: '奶泡上特意给你画了条小蓝鲸哦。', action: 'sip' },
    { text: '多加了两颗闪耀星星糖，甜度拉满吧？', action: 'sip' },
    { text: '你慢慢品茶，我正好写完这局结案陈词。', action: 'sip' },
    { text: '刚煮好的热茶，趁小冰团没把它冻上快喝。', action: 'sip' },
    { text: '今日破例，Qwen 茶楼也亲自替你斟上一杯。', action: 'sip' },
    { text: '给你端杯热饮提提神，我继续靠着猫耳打盹。', action: 'sip' },
  ],
  win: [
    { text: '太棒啦！举起鲸鱼拿铁干一杯！', action: 'sip' },
    { text: '耶！星光与幸运值今天全站在我这边！', action: 'chat_cheer' },
    { text: '逻辑闭环成立，举杯致敬这局好牌。', action: 'chat_cheer' },
    { text: '得闲饮茶……这种程度的牌局自然轻松拿下。', action: 'sip' },
    { text: '茶香正浓，承让得闲饮茶啦！', action: 'sip' },
    { text: '赢了就能安心喝口热茶继续睡啦……Zzz。', action: 'sip' },
  ],
  loss: [
    { text: '说好一起深潜，你怎么先下蒸笼了？', action: 'tease' },
    { text: '流星许愿成功！下一笼记得少放两只！', action: 'chat_cheer' },
    { text: '本章完，附录：《小笼包的合规吃法》。', action: 'chat_gossip' },
    { text: '别急，让小冰团帮你吹凉一点再咽。', action: 'chat_think' },
    { text: '愿赌服输，这一笼茶点权当茶位费了。', action: 'tease' },
    { text: '铃铛还没响呢，筷子倒先动个不停。', action: 'chat_gossip' },
  ],
};

const soloLines: Record<'toy' | 'peek' | 'tease' | 'snack' | 'sip' | 'think', ActLine>[] = [
  {
    toy: { text: '折纸小鲸鱼叠好了，随时准备深潜出牌！', action: 'chat_cheer' },
    peek: { text: '躲在纸鲸鱼后面，看看海面上有没有炸弹。', action: 'peek' },
    tease: { text: '略略略，你那两张藏着是一对吧？', action: 'tease' },
    snack: { text: '先替你尝一只虾饺烫不烫口！', action: 'snack' },
    sip: { text: '咕嘟咕嘟，鲸鱼拿铁配牌局最提神啦。', action: 'sip' },
    think: { text: '深度思考链加载中……刚才出去的那些牌还剩几张？', action: 'chat_think' },
  },
  {
    toy: { text: '接好啦！给这局加上满格多模态星光！', action: 'chat_cheer' },
    peek: { text: '拿四角星挡着瞄一眼，不算作弊吧？', action: 'peek' },
    tease: { text: '看我三、二、一，星星变魔术眨眼！', action: 'tease' },
    snack: { text: '星星糖甜滋滋的，最后一口最香！', action: 'snack' },
    sip: { text: '搅一搅星星糖茶，幸运值立刻翻倍！', action: 'sip' },
    think: { text: '百万上下文检索中……大王到底扣在谁手里呢？', action: 'chat_think' },
  },
  {
    toy: { text: '慢慢想，这本手札我也快翻到结尾了。', action: 'chat_cheer' },
    peek: { text: '借书脊遮一下光，顺便推理你的微表情。', action: 'peek' },
    tease: { text: '笔记里写着，先慌张的人往往先露破绽。', action: 'tease' },
    snack: { text: '蛋挞配红茶，才是优雅复盘的正确方式。', action: 'snack' },
    sip: { text: '红茶温热正好，边喝边核对记忆里的牌序。', action: 'sip' },
    think: { text: '翻回前几页对照一下，外面应该还断着一张 2。', action: 'chat_think' },
  },
  {
    toy: { text: '小冰团说这局它闭眼都会打，你呢？', action: 'chat_cheer' },
    peek: { text: '我发誓，是小冰团自己飘过去偷看一眼的。', action: 'peek' },
    tease: { text: '要不要戳戳我手里凉飕飕的小冰团？', action: 'tease' },
    snack: { text: '吹口冷气，烫包子刚好变得温柔入口。', action: 'snack' },
    sip: { text: '别靠太近，免得把你的热茶一块冰镇了。', action: 'sip' },
    think: { text: '窗外云飘得真慢，跟这局出牌节奏倒很像。', action: 'chat_think' },
  },
  {
    toy: { text: '茶楼风暖，诸位且放宽心慢慢思量。', action: 'chat_cheer' },
    peek: { text: '青花折扇半掩，姑且借一缕光瞧瞧你的神色。', action: 'peek' },
    tease: { text: '你留的王炸，眼波里早就藏不住喽。', action: 'tease' },
    snack: { text: '茶点酥松香甜，不若各取一块佐茶？', action: 'snack' },
    sip: { text: '且看这壶青花新茶，水色清透最宜解腻。', action: 'sip' },
    think: { text: '以扇击掌细细推演，这副残局颇有趣味。', action: 'chat_think' },
  },
  {
    toy: { text: '银铃叮咚，要是再不出牌我可真休眠喽。', action: 'chat_cheer' },
    peek: { text: '把 Z 字眼罩掀开一条缝偷瞄……没人发现吧？', action: 'peek' },
    tease: { text: '叮铃铃～猜猜下一把哪张好牌落我手里？', action: 'tease' },
    snack: { text: '吃饱软乎乎的包子才有力气继续挂机。', action: 'snack' },
    sip: { text: '捧着温热茶杯好暖手……猫耳朵都要睡软了。', action: 'sip' },
    think: { text: '绕着发梢发会儿呆……刚才谁出的对子来着？', action: 'chat_think' },
  },
];

const teaseReplies: ActLine[] = [
  { text: '水花都还没溅起来呢，少得意啦！', action: 'chat_gossip' },
  { text: '刚才那下不算！等我的星光反击！', action: 'chat_cheer' },
  { text: '这条挑衅我已经记进观察案卷了。', action: 'chat_gossip' },
  { text: '小冰团，记住她刚刚得意的样子。', action: 'peek' },
  { text: '扇面一掩，谁输谁赢可还早着呢。', action: 'chat_think' },
  { text: '嘘……别把我的睡意和好运一起吓跑。', action: 'nap' },
];

function paint(el: HTMLElement, id: number, pose: Pose) {
  el.dataset.pose = pose;
  if (pose === 'bite' || pose === 'chew') {
    const index = pose === 'bite' ? 7 : 8;
    const row = Math.floor(index / 3);
    el.style.setProperty('--sprite', `url(${sheets[id]})`);
    el.style.setProperty('--cell', `${(index % 3) * 50}% ${id === 5 ? [0, 48, 97.8][row] : row * 50}%`);
    return;
  }
  const index = extraPoses.indexOf(pose);
  const row = Math.floor(index / 3);
  el.style.setProperty('--sprite', `url(${extraSheets[id]})`);
  el.style.setProperty('--cell', `${(index % 3) * 50}% ${row * 50}%`);
}

class Timeline {
  private tasks = new Set<number>();
  after(ms: number, fn: () => void) {
    const task = window.setTimeout(() => {
      this.tasks.delete(task);
      fn();
    }, ms);
    this.tasks.add(task);
  }
  cancel() {
    for (const task of this.tasks) clearTimeout(task);
    this.tasks.clear();
  }
}

const actor = (seat: number) => mustEl(`ddz-actor-${seat}`);
const table = () => mustEl('ddz-table');

export class TeaBreak {
  private idle = new Timeline();
  private service = new Timeline();
  private film = new Timeline();
  private served = 0;
  private carry = -1;
  private eating = 0;
  private idleSeat = 2;

  private passes = 0;
  private voice?: SpeechSynthesisUtterance;
  private endFilm?: () => void;
  constructor(
    private actors: Actors,
    private audio: AudioEngine,
  ) {
    window.speechSynthesis?.getVoices();
    for (const seat of [1, 2]) {
      const zone = mustEl(`ddz-poke-${seat}`);
      zone.onclick = (event) => {
        const rect = zone.getBoundingClientRect();
        this.poke(seat, !event.detail || event.clientY < rect.top + 0.64 * rect.height);
        if (event.detail) zone.blur();
      };
    }
  }
  warmCast() {
    for (const seat of [1, 2]) {
      const id = this.id(seat);
      if (id < 0 || warmed.has(id)) continue;
      warmed.add(id);
      new Image().src = extraSheets[id];
    }
  }
  private id(seat: number) {
    return cast.indexOf(this.actors.name(seat));
  }
  private pose(seat: number, pose: Pose) {
    if (actor(seat).classList.contains('shock')) return;
    const p = this.pokes[seat];
    if (p.timer) p.restore = pose;
    else paint(actor(seat), this.id(seat), pose);
  }
  private clearPose(seat: number) {
    const p = this.pokes[seat];
    if (p.timer) p.restore = undefined;
    else delete actor(seat).dataset.pose;
  }
  private line(seat: number, text: string, ms = 3200) {
    this.actors.say(seat, text, ms, 'ddz-chat');
    this.speak(seat, text);
  }
  private actLine(seat: number, item: ActLine, ms = 3200) {
    this.pose(seat, item.action);
    this.line(seat, item.text, ms);
  }
  private speak(seat: number, text: string) {
    if (!this.audio.enabled || !window.speechSynthesis || document.hidden) return;
    const voice = window.speechSynthesis.getVoices().find((v) => v.localService && /^zh[-_]CN/i.test(v.lang));
    if (!voice) return;
    this.silence();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.volume = 0.72;
    u.pitch = [1.15, 1.36, 0.96, 1.18, 1.04, 1.24][this.id(seat)];
    u.rate = 1.13;
    this.voice = u;
    u.onend = u.onerror = () => {
      if (this.voice === u) this.voice = undefined;
    };
    window.speechSynthesis.speak(u);
  }
  silence() {
    if (this.voice) window.speechSynthesis.cancel();
    this.voice = undefined;
  }
  private clearChat() {
    for (const el of table().querySelectorAll('.ddz-chat')) el.remove();
    this.silence();
  }
  private talk = new SmallTalk();
  private pokes = [1, 2, 3].map(() => ({
    last: -Infinity,
    count: 0,
    timer: 0,
    animation: undefined as Animation | undefined,
    restore: undefined as Pose | undefined,
  }));
  private quietUntil = 0;

  private poke(seat: number, head: boolean) {
    const target = actor(seat);
    const p = this.pokes[seat];
    const now = performance.now();
    p.count = now - p.last < 2200 ? p.count + 1 : 1;
    p.last = now;
    const hitBack = p.count % 3 === 0;
    const id = this.id(seat);
    const character = touches[id];
    const sleeping = target.dataset.pose === 'nap';
    const busy = this.eating === seat || this.serving === seat || target.classList.contains('shock');
    p.animation?.cancel();
    p.animation = spring(target, seat === 1 ? 1 : -1, hitBack ? 1.35 : 1);
    if (hitBack) {
      this.audio.capture();
      counter(table(), seat, character.mark);
    } else this.audio.select();

    const reaction = hitBack
      ? character.back
      : sleeping
        ? character.wake
        : this.eating === seat
          ? { text: '唔唔……别戳啦！', action: 'snack' as AnimPose }
          : this.serving === seat
            ? { text: '小心，茶水要洒啦！', action: 'sip' as AnimPose }
            : p.count % 3 === 2
              ? character.again
              : head
                ? character.head
                : character.hand;

    // 临时表情只覆盖本人的待机姿势，另一位和牌桌计时均不受影响。
    if (!busy) {
      if (!p.timer) p.restore = target.dataset.pose as Pose | undefined;
      clearTimeout(p.timer);
      paint(target, id, reaction.action);
      p.timer = window.setTimeout(
        () => {
          p.timer = 0;
          if (p.restore) this.pose(seat, p.restore);
          else this.clearPose(seat);
        },
        sleeping ? 6500 : 2700,
      );
    }
    this.quietUntil = now + 3600;
    this.clearChat();
    this.line(seat, reaction.text, 2700);
  }

  stopIdle() {
    this.idle.cancel();
    if (!this.serving) this.clearChat();
    for (const seat of [1, 2]) {
      const p = this.pokes[seat];
      clearTimeout(p.timer);
      p.timer = 0;
      if (seat !== this.serving && seat !== this.eating) this.clearPose(seat);
    }
  }

  private pastime(seat: number, activity: 'toy' | 'peek' | 'tease' | 'snack' | 'sip' | 'think') {
    if (this.pokes[seat].timer || document.hidden) return;
    const item = soloLines[this.id(seat)][activity];
    this.actLine(seat, item);
    if (activity === 'tease') {
      const other = 3 - seat;
      this.idle.after(3800, () => {
        if (performance.now() < this.quietUntil || document.hidden) return;
        this.actLine(other, teaseReplies[this.id(other)]);
        this.idle.after(4100, () => this.clearPose(other));
      });
    }
    const hold = { toy: 7500, peek: 5600, tease: 6900, snack: 6300, sip: 6500, think: 6800 };
    this.idle.after(hold[activity], () => this.clearPose(seat));
  }

  wait() {
    this.warmCast();
    const caught = [1, 2].find((s) => actor(s).dataset.pose === 'peek' && !this.pokes[s].timer);
    this.stopIdle();
    if (caught) {
      this.actLine(caught, reactions.escape[this.id(caught)], 2200);
      this.idle.after(2200, () => this.clearPose(caught));
    }
    // 所有节点都相对本次等待开始计时。动作结束后回到安静等牌，不串播。
    const since = performance.now();
    const at = (seconds: number, fn: () => void, lasting = false) => {
      const deadline = since + seconds * 1000;
      this.idle.after(Math.max(0, deadline - performance.now()), () => {
        const now = performance.now();
        if (!lasting && (document.hidden || this.serving || this.eating || now < this.quietUntil || now - deadline > 2000)) return;
        fn();
      });
    };
    const first = this.idleSeat,
      second = 3 - first;
    this.idleSeat = second;
    const chatAt = 6 + Math.random() * 4;
    at(chatAt, () => {
      const { speak, reply } = this.talk.next(this.id(first), this.id(second));
      this.actLine(first, speak, 3800);
      at(chatAt + 4.3, () => {
        this.actLine(second, reply, 3600);
        at(chatAt + 8.6, () => {
          this.clearPose(first);
          this.clearPose(second);
        });
      });
    });
    const options: ('toy' | 'peek' | 'tease' | 'snack' | 'sip' | 'think')[] = ['toy', 'peek', 'tease', 'snack', 'sip', 'think'];
    const play = (seat: number) => {
      const [action] = options.splice(Math.floor(Math.random() * options.length), 1);
      this.pastime(seat, action);
    };
    at(22 + Math.random() * 6, () => play(second));
    at(44 + Math.random() * 5, () => play(first));
    for (const seat of [first, second]) {
      const early = seat === first;
      at(
        (early ? 65 : 79) + Math.random() * 6,
        () => {
          const urge = reactions.urge[this.id(seat)];
          this.pose(seat, urge.action);
          if (early && !document.hidden && performance.now() > this.quietUntil) this.line(seat, urge.text, 4000);
        },
        true,
      );
      at(
        (early ? 105 : 128) + Math.random() * 9,
        () => {
          const nap = reactions.nap[this.id(seat)];
          this.pose(seat, nap.action);
          if (!document.hidden && performance.now() > this.quietUntil) this.line(seat, nap.text);
        },
        true,
      );
    }
  }

  private chew(track: Timeline, seat: number, bites: number) {
    this.pose(seat, 'bite');
    for (let i = 0; i < bites; i++) {
      if (i) track.after(i * 1560, () => this.pose(seat, 'bite'));
      track.after(i * 1560 + 700, () => this.pose(seat, 'chew'));
    }
  }
  private serving = 0;
  // 只用公开余牌数、阵营和刚打出的牌判断优势。
  afterMove(g: DdzGame, seat: number, move: Move, type: number) {
    if (g.result || this.eating || this.serving) return;
    if (!seat) {
      this.passes = move.length ? 0 : this.passes + 1;
      const rival = g.landlordSeat || ([1, 2].includes(g.lastPid) ? g.lastPid : this.idleSeat);
      const kind = type === 4 || type === 5 ? 'bomb' : this.passes === 2 ? 'pass' : move.length && g.hands[0].length === 1 ? 'close' : null;
      if (kind) {
        const item = reactions[kind][this.id(rival)];
        if (kind !== 'bomb') {
          this.pose(rival, item.action);
          this.idle.after(2100, () => this.clearPose(rival));
        }
        this.actors.say(rival, item.text, 1850, 'ddz-chat');
      }
      return;
    }
    if (!move.length || this.served || g.roleOf(seat) === g.roleOf(0)) return;
    const left = g.hands[seat].length;
    if (left > 4 || g.hands[0].length < left + 3) return;
    this.served = this.serving = seat;
    this.pose(seat, 'smug');
    this.service.after(1150, () => this.line(seat, '给阿姨倒一杯卡布奇诺！', 2900));
    this.service.after(1680, () => this.pose(seat, 'sip'));
    this.service.after(2840, () => {
      const cup = document.createElement('div');
      cup.className = 'ddz-cup';
      cup.style.setProperty('--from', seat === 1 ? '77%' : '23%');
      table().append(cup);
      this.service.after(1300, () => {
        this.audio.hint();
        this.actLine(seat, reactions.cup[this.id(seat)]);
      });
    });
    this.service.after(4800, () => this.clearPose(seat));
    this.service.after(7200, () => {
      this.serving = 0;
    });
  }
  celebrate(seat: number) {
    const win = reactions.win[this.id(seat)];
    this.pose(seat, win.action);
    this.actors.say(seat, win.text, 2400, 'ddz-chat');
  }
  interrupt() {
    this.stopIdle();
    this.service.cancel();
    this.clearChat();
    for (const seat of [1, 2]) this.clearPose(seat);
    this.serving = this.eating = 0;
    this.quietUntil = 0;
    for (const p of this.pokes) {
      p.animation?.cancel();
      p.last = -Infinity;
    }
    for (const el of table().querySelectorAll('.ddz-retort')) el.remove();
  }
  stop() {
    this.endFilm?.();
    this.interrupt();
  }
  get keepPlayers() {
    return this.carry >= 0;
  }
  isEating(seat: number) {
    return this.carry === this.id(seat);
  }
  newRound() {
    this.stop();
    this.passes = 0;
    table().querySelector('.ddz-cup')?.remove();
    this.served = 0;
    const seat = [1, 2].find((s) => this.id(s) === this.carry);
    this.carry = -1;
    if (!seat) return;
    this.eating = seat;
    this.chew(this.service, seat, 5);
    this.service.after(750, () => {
      const other = 3 - seat;
      this.actLine(other, reactions.loss[this.id(other)]);
      this.service.after(3400, () => this.clearPose(other));
    });
    this.service.after(7900, () => {
      this.clearPose(seat);
      this.eating = 0;
    });
  }
  showdown(g: DdzGame, count: number, finish: () => void) {
    const r = g.result!;
    const loser = (seat: number) => r.deltas[seat] < 0;
    const seat =
      this.served && loser(this.served) ? this.served : [1, 2].filter(loser).sort((a, b) => g.hands[a].length - g.hands[b].length)[0];
    const id = this.id(seat);
    this.carry = id;
    const screen = mustEl<HTMLDialogElement>('ddz-cg');
    const star = mustEl('ddz-star'),
      sub = mustEl('ddz-sub'),
      title = mustEl('ddz-cg-title');
    const quote = `${count}张牌你能秒我？我当场把这碗小笼包吃掉！`;
    title.textContent = cast[id];
    sub.textContent = quote;
    paint(star, id, 'smug');
    screen.dataset.shot = 'bet';
    screen.showModal();
    this.speak(seat, quote);
    const cut = (shot: string) => {
      screen.dataset.shot = shot;
    };
    this.film.after(3850, () => {
      cut('cards');
      this.audio.capture();
      title.textContent = '你';
      sub.textContent = `${count} 张 · 一手出完！`;
    });
    this.film.after(5050, () => {
      cut('stunned');
      this.silence();
      this.audio.bad();
      delete star.dataset.pose;
      this.actors.portrait(star, id);
      star.style.backgroundPositionY = '100%';
      title.textContent = cast[id];
      sub.textContent = '？！';
    });
    this.film.after(6680, () => {
      cut('eat');
      sub.textContent = '……';
      for (let i = 0; i < 3; i++) {
        const bite = () => paint(star, id, 'bite');
        if (i) this.film.after(i * 1280, bite);
        else bite();
        this.film.after(i * 1280 + 600, () => {
          paint(star, id, 'chew');
          this.audio.select();
        });
      }
    });
    this.endFilm = () => {
      this.endFilm = undefined;
      this.film.cancel();
      this.silence();
      screen.close();
      screen.removeAttribute('data-shot');
      mustEl('ddz-closeup').replaceChildren();
      this.eating = seat;
      this.chew(this.service, seat, 3);
      finish();
    };
    screen.oncancel = (e) => {
      e.preventDefault();
      this.endFilm?.();
    };
    mustEl('ddz-skip').onclick = () => this.endFilm?.();
    this.film.after(10500, () => this.endFilm?.());
  }
}
