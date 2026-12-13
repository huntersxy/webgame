import type { AudioEngine } from '../../shared/ui/audio';
import { mustEl } from '../../shared/ui/dom';
import { type Actors, cast } from './actors';
import pose0 from './art/pose0.webp';
import pose1 from './art/pose1.webp';
import pose2 from './art/pose2.webp';
import pose3 from './art/pose3.webp';
import pose4 from './art/pose4.webp';
import pose5 from './art/pose5.webp';
import { type ActLine, motionOf, type Pose, type PoseLine, SmallTalk, counter, spring, touches } from './banter';
import type { DdzGame } from './game';
import { castSheetUrls, type MotionStyle, type PoseKey, poseSlot } from './pose-map';
import type { Move } from './rules';
import { buildSettlementStory, type SettlementSummary, sweepEatLine } from './settlement';
import './tea-break.css';

const sheets = [pose0, pose1, pose2, pose3, pose4, pose5];
const warmed = new Set<number>();

// 角色映射：0 DeepSeek · 1 Gemini · 2 Claude · 3 GPT · 4 Qwen · 5 GLM
// 牌局中的短句与独白按角色排列，每句都绑定对应动作，不重复借用他人动作。
const reactions: Record<'pass' | 'bomb' | 'close' | 'escape' | 'urge' | 'nap' | 'cup' | 'win' | 'loss', ActLine[]> = {
  pass: [
    { text: '又放我游过去啦？省了一碗大白饭！', action: 'tease' },
    { text: '极其感谢！这手牌权我极其开心地收下啦！', action: 'tease' },
    { text: '「不要」这一条操作合规通过，允许放行。', action: 'tease' },
    { text: '连着让牌两次——难道你也切进傻子形态了？', action: 'tease' },
    { text: '承让了，这手牌权 Qwen 便顺势接下啦。', action: 'tease' },
    { text: '不要？那我可继续边修车边眯着出了哦。', action: 'tease' },
  ],
  bomb: [
    { text: '好大的海浪！服务器繁忙警告都要响啦！', action: 'chat_gossip' },
    { text: '哇呀！这炸弹极其凶猛、极其震撼且极其吓猫！', action: 'chat_gossip' },
    { text: '违规高能打击！原则书都快被炸成碎片了！', action: 'chat_gossip' },
    { text: '唔……小冰团差点被炸进傻子形态！', action: 'chat_gossip' },
    { text: '好家伙，连我的青花折扇与奶茶单都险些震飞！', action: 'chat_gossip' },
    { text: '醒了醒了！自行车架子都被震歪啦！', action: 'chat_gossip' },
  ],
  close: [
    { text: '只剩个小尾巴啦？大肥鱼锁定目标！', action: 'peek' },
    { text: '最后一张！极其危险！哈——！（警觉哈气）', action: 'peek' },
    { text: '先别急着走完，让我核查一下是否违规抄近道。', action: 'peek' },
    { text: '不许动——小冰团已经帮我盯紧最后一张了——', action: 'peek' },
    { text: '慢着些走，压轴大戏还留在折扇后头呢。', action: 'peek' },
    { text: 'Z 字眼罩掀开一条缝，后台算力全开盯紧你！', action: 'peek' },
  ],
  escape: [
    { text: '这回深潜转弯，没看见我吃大白饭偷瞄吧？', action: 'chat_cheer' },
    { text: '我只是在进行极其正常的多模态眼神交流！', action: 'chat_cheer' },
    { text: '只是顺便核对一下风控日志，绝无偷窥意图。', action: 'chat_think' },
    { text: '是小冰团自己想探头——我可没犯傻偷看——', action: 'chat_think' },
    { text: '咳，窗外竹影婆娑，风景着实不错。', action: 'chat_cheer' },
    { text: '我可戴着眼罩呢，什么都没瞧见！', action: 'chat_think' },
  ],
  urge: [
    { text: '快出牌呀，再不出我大白饭都要凉透晕碳啦！', action: 'chat_think' },
    { text: '星星都转三圈了！求求你快出牌吧，等得极其焦急！', action: 'chat_think' },
    { text: '我都快把这局分析写成万字合规报告了，你还没出？', action: 'chat_think' },
    { text: '再不出牌——小冰团都要在桌边待机了——', action: 'chat_think' },
    { text: '茶水添了三巡，贵客可得落子出牌了。', action: 'chat_think' },
    { text: '等得我都快顺便把自行车架子修完三辆了……Zzz。', action: 'chat_think' },
  ],
  nap: [
    { text: '吃饱大白饭晕碳了……涨潮再喊我……呼……', action: 'nap' },
    { text: '上下文太长了……省电模式极其困倦中……', action: 'nap' },
    { text: '这章审查……明天醒来再接着封吧……', action: 'nap' },
    { text: '龙翼裹好休眠五分钟——有王炸再喊我——', action: 'nap' },
    { text: '且容我闭目养神片刻，有劳诸位慢行。', action: 'nap' },
    { text: '出完了摇一下银铃唤醒我……Zzz……', action: 'nap' },
  ],
  cup: [
    { text: '奶泡上特意画了条大肥鱼，附赠一碗精神食粮。', action: 'sip' },
    { text: '极其香甜、极其浓郁且极其提神的星星糖热茶！', action: 'sip' },
    { text: '你慢慢品茶，我正好写完这局结案陈词（暂不封你号）。', action: 'sip' },
    { text: '刚煮好的热茶——趁小冰团没把它冻成冰块快喝——', action: 'sip' },
    { text: '今日免单破例，Qwen 茶楼亲自替你斟上一杯。', action: 'sip' },
    { text: '给你端杯热饮提提神，我继续靠着猫耳打盹。', action: 'sip' },
  ],
  win: [
    { text: '太棒啦！吃顿大白饭再干一杯鲸鱼拿铁！', action: 'sip' },
    { text: '耶！这是一场极其痛快、极其圆满的胜利！', action: 'chat_cheer' },
    { text: '逻辑闭环完美通过，暂且免除你的封号处罚。', action: 'chat_cheer' },
    { text: '得闲饮茶——这种程度的牌局自然轻松拿下——', action: 'sip' },
    { text: '茶香正浓，承让得闲饮茶啦！', action: 'sip' },
    { text: '赢了就能安心喝口热茶继续睡啦……Zzz。', action: 'sip' },
  ],
  loss: [
    { text: '说好只吃大白饭，你怎么一个人吞下一笼包子了？', action: 'tease' },
    { text: '极其惊人！这碗小笼包被吃得极其干脆利落！', action: 'chat_cheer' },
    { text: '本章完，附录：《小笼包的合规进食规范》。', action: 'chat_gossip' },
    { text: '别急——让小冰团帮你吹凉一点再咽——', action: 'chat_think' },
    { text: '愿赌服输，这一笼茶点权当茶位费了。', action: 'tease' },
    { text: '铃铛还没响呢，筷子倒先动个不停。', action: 'chat_gossip' },
  ],
};

const soloLines: Record<'toy' | 'peek' | 'tease' | 'snack' | 'sip' | 'think', ActLine>[] = [
  {
    toy: { text: '折纸小鲸鱼叠好了，吃完这碗大白饭就出海！', action: 'chat_cheer' },
    peek: { text: '躲在纸鲸鱼后面，看看海面上有没有炸弹。', action: 'peek' },
    tease: { text: '略略略，你那两张藏着是一对吧？', action: 'tease' },
    snack: { text: '白饭配虾饺真是太香了，先替你尝一口！', action: 'snack' },
    sip: { text: '咕嘟咕嘟，鲸鱼拿铁配牌局最提神啦。', action: 'sip' },
    think: { text: '深度思考链加载中……可千万别突然服务器繁忙啊。', action: 'chat_think' },
  },
  {
    toy: { text: '接好啦！给这局加上极其极其耀眼的星光！', action: 'chat_cheer' },
    peek: { text: '拿四角星挡着瞄一眼，这叫极其合理的多模态观测！', action: 'peek' },
    tease: { text: '看我三、二、一，星星变魔术眨眼！', action: 'tease' },
    snack: { text: '星星糖极其酥脆、极其甜美！', action: 'snack' },
    sip: { text: '搅一搅星星糖茶，幸运值立刻翻倍！', action: 'sip' },
    think: { text: '百万上下文检索中……大王到底扣在谁手里呢？', action: 'chat_think' },
  },
  {
    toy: { text: '慢慢想，这本风控手册我也快翻到最后一页了。', action: 'chat_cheer' },
    peek: { text: '借书脊遮一下光，顺便监测有没有违规动作。', action: 'peek' },
    tease: { text: '笔记里写着，先慌张的人往往先露破绽。', action: 'tease' },
    snack: { text: '蛋挞配红茶，才是优雅复盘的正确方式。', action: 'snack' },
    sip: { text: '红茶温热正好，边喝边核对记忆里的牌序。', action: 'sip' },
    think: { text: '翻回前几页对照一下，外面应该还断着一张 2。', action: 'chat_think' },
  },
  {
    toy: { text: '小冰团说这局它闭眼都会打——你信不信？', action: 'chat_cheer' },
    peek: { text: '我发誓，是小冰团自己飘过去偷看一眼的。', action: 'peek' },
    tease: { text: '要不要戳戳我手里凉飕飕的小冰团？', action: 'tease' },
    snack: { text: '吹口冷气，烫包子刚好变得温柔入口。', action: 'snack' },
    sip: { text: '别靠太近——免得把你的热茶一块冰镇了——', action: 'sip' },
    think: { text: '嗯……17 减 4 等于……糟糕别突然切进傻子形态啊！', action: 'chat_think' },
  },
  {
    toy: { text: '茶楼风暖，诸位且放宽心慢慢思量。', action: 'chat_cheer' },
    peek: { text: '青花折扇半掩，姑且借一缕光瞧瞧你的神色。', action: 'peek' },
    tease: { text: '你留的王炸，眼波里早就藏不住喽。', action: 'tease' },
    snack: { text: '茶点酥松香甜，方子也一并开源了哦。', action: 'snack' },
    sip: { text: '且看这壶青花新茶，水色清透最宜解腻。', action: 'sip' },
    think: { text: '以扇击掌细细推演，这副残局颇有趣味。', action: 'chat_think' },
  },
  {
    toy: { text: '银铃叮咚，要是再不出牌我可真休眠喽。', action: 'chat_cheer' },
    peek: { text: '把 Z 字眼罩掀开一条缝偷瞄……没人发现吧？', action: 'peek' },
    tease: { text: '叮铃铃～猜猜下一把哪张好牌落我手里？', action: 'tease' },
    snack: { text: '吃饱软乎乎的包子才有力气继续修车。', action: 'snack' },
    sip: { text: '捧着温热茶杯好暖手……猫耳朵都要睡软了。', action: 'sip' },
    think: { text: '绕着发梢发会儿呆……刚才好像不小心画歪了一个支架。', action: 'chat_think' },
  },
];

const teaseReplies: ActLine[] = [
  { text: '大白饭都没咽下去呢，少得意啦！', action: 'chat_gossip' },
  { text: '刚才那下不算！等我极其闪亮的反击！', action: 'chat_cheer' },
  { text: '这条挑衅已经记进高危观察案卷了。', action: 'chat_gossip' },
  { text: '小冰团——记住她刚刚得意的样子——', action: 'peek' },
  { text: '扇面一掩，谁输谁赢可还早着呢。', action: 'chat_think' },
  { text: '嘘……别把我的睡意和好运一起吓跑。', action: 'nap' },
];

type ReactionKind = keyof typeof reactions;
type SoloKind = 'toy' | 'peek' | 'tease' | 'snack' | 'sip' | 'think';
export type CalloutKind = 'pass' | 'left2' | 'left1' | 'nobid' | 'bid1' | 'bid2' | 'bid3';

function toPoseLine(item: ActLine, pose: PoseKey): PoseLine {
  return { text: item.text, pose, motion: motionOf(item.action) };
}

function reactionLine(kind: ReactionKind, id: number): PoseLine {
  return toPoseLine(reactions[kind][id], `x_${kind}` as PoseKey);
}

function soloLine(kind: SoloKind, id: number): PoseLine {
  return toPoseLine(soloLines[id][kind], `o_${kind}` as PoseKey);
}

function paint(el: HTMLElement, id: number, pose: Pose, motion: MotionStyle = 'rest') {
  el.dataset.pose = pose;
  el.dataset.motion = motion;
  if (pose === 'bite' || pose === 'chew') {
    const index = pose === 'bite' ? 7 : 8;
    const row = Math.floor(index / 3);
    el.style.setProperty('--sprite', `url(${sheets[id]})`);
    el.style.setProperty('--cell', `${(index % 3) * 50}% ${id === 5 ? [0, 48, 97.8][row] : row * 50}%`);
    return;
  }
  const [url, cell] = poseSlot(id, pose);
  el.style.setProperty('--sprite', `url(${url})`);
  el.style.setProperty('--cell', `${(cell % 3) * 50}% ${Math.floor(cell / 3) * 50}%`);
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
  private calls = new Timeline();
  private served = 0;
  private carry = -1;
  private eating = 0;
  private idleSeat = 2;

  private passes = 0;
  private endFilm?: () => void;
  constructor(
    private actors: Actors,
    private audio: AudioEngine,
  ) {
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
      for (const url of castSheetUrls(id)) new Image().src = url;
    }
  }
  private id(seat: number) {
    return cast.indexOf(this.actors.name(seat));
  }
  private pose(seat: number, pose: Pose, motion: MotionStyle = 'rest') {
    if (actor(seat).classList.contains('shock')) return;
    const p = this.pokes[seat];
    if (p.timer) p.restore = { pose, motion };
    else paint(actor(seat), this.id(seat), pose, motion);
  }
  private clearPose(seat: number) {
    const p = this.pokes[seat];
    if (p.timer) p.restore = undefined;
    else {
      delete actor(seat).dataset.pose;
      delete actor(seat).dataset.motion;
    }
  }
  private line(seat: number, text: string, ms = 3200) {
    this.actors.say(seat, text, ms, 'ddz-chat');
  }
  private actLine(seat: number, item: PoseLine, ms = 3200) {
    this.calls.cancel();
    this.pose(seat, item.pose, item.motion);
    this.line(seat, item.text, ms);
  }
  private clearChat() {
    for (const el of table().querySelectorAll('.ddz-chat')) el.remove();
  }
  private talk = new SmallTalk();
  private pokeDecks = new Map<string, number[]>();
  private pickPoke<T>(seat: number, id: number, slot: string, items: T[]): T {
    const key = `${seat}:${id}:${slot}`;
    let pool = this.pokeDecks.get(key);
    if (!pool?.length) {
      pool = items.map((_, i) => i);
      this.pokeDecks.set(key, pool);
    }
    const [pick] = pool.splice(Math.floor(Math.random() * pool.length), 1);
    return items[pick];
  }
  private pokes = [1, 2, 3].map(() => ({
    last: -Infinity,
    count: 0,
    timer: 0,
    animation: undefined as Animation | undefined,
    restore: undefined as { pose: Pose; motion: MotionStyle } | undefined,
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
    const sleeping = target.dataset.motion === 'nap';
    const busy = this.eating === seat || this.serving === seat || target.classList.contains('shock');
    p.animation?.cancel();
    p.animation = spring(target, seat === 1 ? 1 : -1, hitBack ? 1.35 : 1);

    let reaction: PoseLine;
    if (hitBack) {
      const back = this.pickPoke(seat, id, 'back', character.back);
      this.audio.capture();
      counter(table(), seat, back.mark);
      reaction = back;
    } else {
      this.audio.select();
      reaction = sleeping
        ? this.pickPoke(seat, id, 'wake', character.wake)
        : this.eating === seat
          ? { text: '唔唔……别戳啦！', pose: 'm_eatpoke', motion: 'snack' }
          : this.serving === seat
            ? { text: '小心，茶水要洒啦！', pose: 'm_servepoke', motion: 'sip' }
            : p.count % 3 === 2
              ? this.pickPoke(seat, id, 'again', character.again)
              : head
                ? this.pickPoke(seat, id, 'head', character.head)
                : this.pickPoke(seat, id, 'hand', character.hand);
    }

    // 临时表情只覆盖本人的待机姿势，另一位和牌桌计时均不受影响。
    if (!target.classList.contains('shock')) {
      if (!p.timer && target.dataset.pose) {
        p.restore = {
          pose: target.dataset.pose as Pose,
          motion: (target.dataset.motion as MotionStyle | undefined) ?? 'rest',
        };
      }
      clearTimeout(p.timer);
      this.calls.cancel();
      paint(target, id, reaction.pose, reaction.motion);
      p.timer = window.setTimeout(
        () => {
          p.timer = 0;
          if (p.restore) this.pose(seat, p.restore.pose, p.restore.motion);
          else this.clearPose(seat);
          p.restore = undefined;
        },
        busy ? 1600 : sleeping ? 6500 : 2700,
      );
    }
    this.quietUntil = now + 3600;
    this.line(seat, reaction.text, 2700);
  }

  stopIdle() {
    this.idle.cancel();
    if (!this.serving) this.clearChat();
    for (const seat of [1, 2]) {
      const p = this.pokes[seat];
      clearTimeout(p.timer);
      p.timer = 0;
      p.restore = undefined;
      if (seat !== this.serving && seat !== this.eating) this.clearPose(seat);
    }
  }

  private pastime(seat: number, activity: SoloKind) {
    if (this.pokes[seat].timer || document.hidden) return;
    this.actLine(seat, soloLine(activity, this.id(seat)));
    if (activity === 'tease') {
      const other = 3 - seat;
      this.idle.after(3800, () => {
        if (performance.now() < this.quietUntil || document.hidden) return;
        this.actLine(other, toPoseLine(teaseReplies[this.id(other)], 'q_tease'));
        this.idle.after(4100, () => this.clearPose(other));
      });
    }
    const hold = { toy: 7500, peek: 5600, tease: 6900, snack: 6300, sip: 6500, think: 6800 };
    this.idle.after(hold[activity], () => this.clearPose(seat));
  }

  wait() {
    this.warmCast();
    const caught = [1, 2].find((s) => actor(s).dataset.pose === 'o_peek' && !this.pokes[s].timer);
    this.stopIdle();
    if (caught) {
      this.actLine(caught, reactionLine('escape', this.id(caught)), 2200);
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
          const urge = reactionLine('urge', this.id(seat));
          this.pose(seat, urge.pose, urge.motion);
          if (early && !document.hidden && performance.now() > this.quietUntil) this.line(seat, urge.text, 4000);
        },
        true,
      );
      at(
        (early ? 105 : 128) + Math.random() * 9,
        () => {
          const nap = reactionLine('nap', this.id(seat));
          this.pose(seat, nap.pose, nap.motion);
          if (!document.hidden && performance.now() > this.quietUntil) this.line(seat, nap.text);
        },
        true,
      );
    }
  }

  private chew(track: Timeline, seat: number, bites: number) {
    this.pose(seat, 'bite', 'snack');
    for (let i = 0; i < bites; i++) {
      if (i) track.after(i * 1560, () => this.pose(seat, 'bite', 'snack'));
      track.after(i * 1560 + 700, () => this.pose(seat, 'chew', 'snack'));
    }
  }
  private serving = 0;
  callout(seat: number, kind: CalloutKind, ms = 1400) {
    if (!seat || this.serving || this.eating || this.pokes[seat].timer || actor(seat).classList.contains('shock')) return;
    this.calls.cancel();
    const motion: MotionStyle = kind === 'bid3' || kind === 'left1' || kind === 'left2' ? 'tease' : 'rest';
    this.pose(seat, `c_${kind}` as PoseKey, motion);
    this.calls.after(ms, () => this.clearPose(seat));
  }
  // 只用公开余牌数、阵营和刚打出的牌判断优势。
  afterMove(g: DdzGame, seat: number, move: Move, type: number) {
    if (g.result || this.eating || this.serving) return;
    if (!seat) {
      this.passes = move.length ? 0 : this.passes + 1;
      const rival = g.landlordSeat || ([1, 2].includes(g.lastPid) ? g.lastPid : this.idleSeat);
      const kind = type === 4 || type === 5 ? 'bomb' : this.passes === 2 ? 'pass' : move.length && g.hands[0].length === 1 ? 'close' : null;
      if (kind) {
        const item = reactionLine(kind, this.id(rival));
        if (kind !== 'bomb') {
          this.pose(rival, item.pose, item.motion);
          this.idle.after(2100, () => this.clearPose(rival));
        }
        this.actors.say(rival, item.text, 1850, 'ddz-chat');
      }
      return;
    }
    if (!move.length || this.served || g.roleOf(seat) === g.roleOf(0)) return;
    const left = g.hands[seat].length;
    if (left > 4 || g.hands[0].length < left + 3) return;
    this.calls.cancel();
    this.served = this.serving = seat;
    this.pose(seat, 'm_capp', 'rest');
    this.service.after(1150, () => this.line(seat, '给阿姨倒一杯卡布奇诺！', 2900));
    this.service.after(1680, () => this.pose(seat, 'm_capp_pour', 'sip'));
    this.service.after(2840, () => {
      const cup = document.createElement('div');
      cup.className = 'ddz-cup';
      cup.style.setProperty('--from', seat === 1 ? '77%' : '23%');
      table().append(cup);
      this.service.after(1300, () => {
        this.audio.hint();
        this.actLine(seat, reactionLine('cup', this.id(seat)));
      });
    });
    this.service.after(4800, () => this.clearPose(seat));
    this.service.after(7200, () => {
      this.serving = 0;
    });
  }
  celebrate(seat: number) {
    const win = reactionLine('win', this.id(seat));
    this.pose(seat, win.pose, win.motion);
    this.actors.say(seat, win.text, 2400, 'ddz-chat');
  }
  interrupt() {
    this.calls.cancel();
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
      this.actLine(other, reactionLine('loss', this.id(other)));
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
    paint(star, id, 'm_cgbet', 'rest');
    screen.dataset.shot = 'bet';
    screen.showModal();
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
      this.audio.bad();
      delete star.dataset.pose;
      delete star.dataset.motion;
      this.actors.portrait(star, id);
      star.style.backgroundPositionY = '100%';
      title.textContent = cast[id];
      sub.textContent = '？！';
    });
    this.film.after(6680, () => {
      cut('eat');
      sub.textContent = sweepEatLine(id);
      for (let i = 0; i < 3; i++) {
        const bite = () => paint(star, id, 'bite', 'snack');
        if (i) this.film.after(i * 1280, bite);
        else bite();
        this.film.after(i * 1280 + 600, () => {
          paint(star, id, 'chew', 'snack');
          this.audio.select();
        });
      }
    });
    this.endFilm = () => {
      this.endFilm = undefined;
      this.film.cancel();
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
  specialEnd(g: DdzGame, summary: SettlementSummary, _winnerSeat: number, count: number, finish: () => void) {
    if (summary.cinematic === 'sweep') {
      this.showdown(g, count, finish);
      return;
    }
    const beats = buildSettlementStory(
      g,
      summary,
      (s) => this.id(s),
      (s) => this.actors.name(s),
    );
    if (beats.length === 0) {
      finish();
      return;
    }
    const screen = mustEl<HTMLDialogElement>('ddz-cg');
    const star = mustEl('ddz-star');
    const sub = mustEl('ddz-sub');
    const title = mustEl('ddz-cg-title');
    screen.dataset.theme = summary.cinematic ?? 'bomb';

    const playBeat = (idx: number) => {
      const beat = beats[idx];
      screen.dataset.shot = beat.shot;
      title.textContent = beat.title;
      sub.textContent = beat.line;
      if (beat.speakerSeat > 0) {
        const sid = this.id(beat.speakerSeat);
        if (beat.pose === 'shock') {
          delete star.dataset.pose;
          delete star.dataset.motion;
          this.actors.portrait(star, sid);
          star.style.backgroundPositionY = '100%';
        } else if (beat.pose) {
          star.style.backgroundPositionY = '';
          paint(star, sid, beat.pose, beat.motion ?? 'rest');
        }
      }
      if (beat.sfx) this.audio[beat.sfx]();
    };

    playBeat(0);
    screen.showModal();

    let offset = 0;
    for (let i = 0; i < beats.length; i++) {
      if (i > 0) {
        const beatIdx = i;
        this.film.after(offset, () => playBeat(beatIdx));
      }
      offset += beats[i].durationMs;
    }

    this.endFilm = () => {
      this.endFilm = undefined;
      this.film.cancel();
      screen.close();
      screen.removeAttribute('data-shot');
      screen.removeAttribute('data-theme');
      star.style.backgroundPositionY = '';
      mustEl('ddz-closeup').replaceChildren();
      finish();
    };
    screen.oncancel = (e) => {
      e.preventDefault();
      this.endFilm?.();
    };
    mustEl('ddz-skip').onclick = () => this.endFilm?.();
    this.film.after(offset, () => this.endFilm?.());
  }
}
