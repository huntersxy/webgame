import { mustEl } from '../../shared/ui/dom';
import type { AudioEngine } from '../../shared/ui/audio';
import { type Actors, cast } from './actors';
import type { DdzGame } from './game';
import type { Move } from './rules';
import pose0 from './art/pose0.webp';
import pose1 from './art/pose1.webp';
import pose2 from './art/pose2.webp';
import pose3 from './art/pose3.webp';
import pose4 from './art/pose4.webp';
import pose5 from './art/pose5.webp';
import {SmallTalk,counter,spring,touches} from './banter';
import './tea-break.css';

const sheets = [pose0, pose1, pose2, pose3, pose4, pose5];
const poses = ['chin', 'nap', 'peek', 'toy', 'tease', 'smug', 'pour', 'bite', 'chew'] as const;
type Pose = (typeof poses)[number];
// 牌局中的短句按牌友排列。只根据公开出牌回应，不能读取玩家牌面。
const reactions = {
  pass: [
    '又放我游过去啦？',
    '再过一次，集齐三星！',
    '「不要」这页你读过了。',
    '连续两次，冻住了？',
    '承让，承让。',
    '不要？那我可不客气喽。',
  ],
  bomb: ['好大的浪！', '星星都给炸散了！', '这页怎么是空白的？', '我的冰团裂开了！', '好家伙，扇子都飞了！', '醒了醒了！耳朵还在响！'],
  close: ['只剩个小尾巴了？', '最后一张，许个愿！', '先别急着翻到封底。', '冰封！不许动！', '慢着，好戏还在后头。', '耳朵竖起来，盯紧了。'],
  escape: ['这回潜水，没看见我吧？', '我在看天花板！', '只是校对一下印刷。', '是冰团先动的！', '咳，窗外风景不错。', '我闭着眼呢！'],
};

const lines = [
  {
    toy: '小鲸鱼折好了，等你出海呢。',
    peek: '我看看海面上有没有炸弹。',
    tease: '你那两张，是一对吧？',
    reply: '水花都没溅起来呢！',
    nap: '涨潮了再叫我……',
    snack: '先替你试试烫不烫。',
    cup: '奶泡给你画了条鲸鱼。',
    loss: '说好下海，怎么下蒸笼了？',
  },
  {
    toy: '这颗星星都转了八百圈了。',
    peek: '我在数星星，没在数你的牌！',
    tease: '看我，三、二、一，眨眼！',
    reply: '刚才那颗星不算，再来！',
    nap: '数到第九十九颗……',
    snack: '最后一只就归我啦！',
    cup: '加了两颗星糖，够甜吧？',
    loss: '流星许愿，下一笼少放两只。',
  },
  {
    toy: '你接着想，我快读到大结局了。',
    peek: '这页怎么还带背面的？',
    tease: '书上说，先笑的人先输。',
    reply: '这条我得写进书里。',
    nap: '这章……明天再读。',
    snack: '书上说，要先开窗，再喝汤。',
    cup: '你慢慢喝，我写结局。',
    loss: '本章完。附录：《小笼包的吃法》。',
  },
  {
    toy: '它说它都会出了，你呢？',
    peek: '我发誓，是它想看的。',
    tease: '要不要摸摸我的小冰团？',
    reply: '小冰团，记住她的牌！',
    nap: '冬眠五分钟……',
    snack: '吹口凉气，刚好入口。',
    cup: '热的，趁我没把它冻上。',
    loss: '冰团，快帮她吹凉一点。',
  },
  {
    toy: '扇子都扇出东风了。',
    peek: '借个光，瞧一眼你的牌面。',
    tease: '你藏的王，都写在脸上了。',
    reply: '扇子一遮，你就看不见了。',
    nap: '好风……正好入梦。',
    snack: '得闲饮茶，顺便食包。',
    cup: '今日破例，茶楼也卖咖啡。',
    loss: '愿赌服输，茶位费算我的。',
  },
  {
    toy: '铃铛响三声，再不出我就睡啦。',
    peek: '猫眼看牌，不算偷看吧？',
    tease: '猜猜哪只铃铛会响？',
    reply: '嘘，别把我的好运吓跑了。',
    nap: '出完了……摇铃叫我。',
    snack: '吃饱才有力气打瞌睡。',
    cup: '给你提神，我先睡会儿。',
    loss: '铃铛没响，筷子倒没停。',
  },
];

function paint(el: HTMLElement, id: number, pose: Pose) {
  const index = poses.indexOf(pose);
  const row = Math.floor(index / 3);
  el.dataset.pose = pose;
  el.style.setProperty('--sprite', `url(${sheets[id]})`);
  el.style.setProperty('--cell', `${(index % 3) * 50}% ${id === 5 ? [0, 48, 97.8][row] : row * 50}%`);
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
    for (const seat of [1,2]){
      const zone=mustEl("ddz-poke-"+seat);
      zone.onclick=(event)=>{
        const rect=zone.getBoundingClientRect();
        this.poke(seat,!event.detail||event.clientY<rect.top+.64*rect.height);
        if(event.detail)zone.blur();
      };
    }
  }
  private id(seat: number) {
    return cast.indexOf(this.actors.name(seat));
  }
  private pose(seat: number, pose: Pose) {
    if (actor(seat).classList.contains('shock')) return;
    const p=this.pokes[seat];
    if(p.timer)p.restore=pose;
    else paint(actor(seat), this.id(seat), pose);
  }
  private clearPose(seat: number) {
    const p=this.pokes[seat];
    if(p.timer)p.restore=undefined;
    else delete actor(seat).dataset.pose;
  }
  private line(seat: number, text: string, ms = 3200) {
    this.actors.say(seat, text, ms, 'ddz-chat');
    this.speak(seat, text);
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
  private talk=new SmallTalk();
  private pokes=[1,2,3].map(()=>({last:-Infinity,count:0,timer:0,animation:undefined as Animation|undefined,restore:undefined as Pose|undefined}));
  private quietUntil=0;

  private poke(seat:number,head:boolean){
    const target=actor(seat);
    const p=this.pokes[seat];
    const now=performance.now();
    p.count=now-p.last<2200?p.count+1:1;
    p.last=now;
    const hitBack=p.count%3===0;
    const character=touches[this.id(seat)];
    const sleeping=target.dataset.pose==='nap';
    const busy=this.eating===seat||this.serving===seat||target.classList.contains('shock');
    p.animation?.cancel();
    p.animation=spring(target,seat===1?1:-1,hitBack?1.35:1);
    if(hitBack){
      this.audio.capture();
      counter(table(),seat,character.mark);
    }else this.audio.select();

    // 临时表情只覆盖本人的待机姿势，另一位和牌桌计时均不受影响。
    if(!busy){
      if(!p.timer)p.restore=target.dataset.pose as Pose|undefined;
      clearTimeout(p.timer);
      paint(target,this.id(seat),hitBack?'smug':sleeping?'chin':p.count%3===2?'tease':head?'peek':'toy');
      p.timer=window.setTimeout(()=>{
        p.timer=0;
        if(p.restore)this.pose(seat,p.restore);else this.clearPose(seat);
      },sleeping?6500:2700);
    }
    this.quietUntil=now+3600;
    this.clearChat();
    const msg=hitBack?character.back:sleeping?character.wake:this.eating===seat?'唔唔……！':this.serving===seat?'小心，咖啡要洒啦！':p.count%3===2?character.again:head?character.head:character.hand;
    this.line(seat,msg,2700);
  }

  stopIdle() {
    this.idle.cancel();
    if (!this.serving) this.clearChat();
    for (const seat of [1, 2]){
      const p=this.pokes[seat];
      clearTimeout(p.timer);
      p.timer=0;
      if (seat !== this.serving && seat !== this.eating) this.clearPose(seat);
    }
  }

  private pastime(seat:number, activity:'toy'|'peek'|'tease'|'snack'){
    if(this.pokes[seat].timer||document.hidden)return;
    const script=lines[this.id(seat)];
    if(activity==='snack')this.chew(this.idle,seat,4);
    else this.pose(seat,activity);
    this.line(seat,script[activity]);
    if(activity==='tease'){
      const other=3-seat;
      this.idle.after(3800,()=>{
        if(performance.now()<this.quietUntil||document.hidden)return;
        this.pose(other,'toy');
        this.line(other,lines[this.id(other)].reply);
        this.idle.after(4100,()=>this.clearPose(other));
      });
    }
    const hold={toy:12500,peek:5600,tease:6900,snack:6300};
    this.idle.after(hold[activity],()=>this.clearPose(seat));
  }

  wait() {
    const caught=[1,2].find(s=>actor(s).dataset.pose==='peek'&&!this.pokes[s].timer);
    this.stopIdle();
    if(caught){
      this.pose(caught,'chin');
      this.line(caught,reactions.escape[this.id(caught)],2000);
      this.idle.after(2000,()=>this.clearPose(caught));
    }
    // 所有节点都相对本次等待开始计时。动作结束后回到安静等牌，不串播。
    const since=performance.now();
    const at=(seconds:number,fn:()=>void,lasting=false)=>{
      const deadline=since+seconds*1000;
      this.idle.after(Math.max(0,deadline-performance.now()),()=>{
        const now=performance.now();
        if(!lasting&&(document.hidden||this.serving||this.eating||now<this.quietUntil||now-deadline>2000))return;
        fn();
      });
    };
    const first=this.idleSeat,second=3-first;
    this.idleSeat=second;
    const chatAt=6+Math.random()*4;
    at(chatAt,()=>{
      const [topic,reply]=this.talk.next();
      this.line(first,topic,3800);
      at(chatAt+4.3,()=>this.line(second,reply,3600));
    });
    const options:('toy'|'peek'|'tease'|'snack')[]=['toy','peek','tease','snack'];
    const play=(seat:number)=>{
      const [action]=options.splice(Math.floor(Math.random()*options.length),1);
      this.pastime(seat,action);
    };
    at(22+Math.random()*6,()=>play(second));
    at(44+Math.random()*5,()=>play(first));
    for(const seat of [first,second]){
      const early=seat===first;
      at((early?65:79)+Math.random()*6,()=>{
        this.pose(seat,'chin');
        if(early&&!document.hidden&&performance.now()>this.quietUntil)this.line(seat,'快点吧，我等的花都谢了！',4000);
      },true);
      at((early?105:128)+Math.random()*9,()=>{
        this.pose(seat,'nap');
        if(!document.hidden&&performance.now()>this.quietUntil)this.line(seat,lines[this.id(seat)].nap);
      },true);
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
      const reaction =
        type === 4 || type === 5 ? 'bomb' : this.passes === 2 ? 'pass' : move.length && g.hands[0].length === 1 ? 'close' : null;
      if (reaction) {
        if (reaction !== 'bomb') {
          this.pose(rival, reaction === 'pass' ? 'tease' : 'peek');
          this.idle.after(1000, () => this.clearPose(rival));
        }
        this.actors.say(rival, reactions[reaction][this.id(rival)], 1580, 'ddz-chat');
      }
      return;
    }
    if (!move.length || this.served || g.roleOf(seat) === g.roleOf(0)) return;
    const left = g.hands[seat].length;
    if (left > 4 || g.hands[0].length < left + 3) return;
    this.served = this.serving = seat;
    this.pose(seat, 'smug');
    this.service.after(1150, () => this.line(seat, '给阿姨倒一杯卡布奇诺！', 2900));
    this.service.after(1680, () => this.pose(seat, 'pour'));
    this.service.after(2840, () => {
      const cup = document.createElement('div');
      cup.className = 'ddz-cup';
      cup.style.setProperty('--from', seat === 1 ? '77%' : '23%');
      table().append(cup);
      this.service.after(1300, () => {
        this.audio.hint();
        this.line(seat, lines[this.id(seat)].cup);
      });
    });
    this.service.after(4500, () => this.clearPose(seat));
    this.service.after(7200, () => {
      this.serving = 0;
    });
  }
  interrupt() {
    this.stopIdle();
    this.service.cancel();
    this.clearChat();
    for (const seat of [1, 2]) this.clearPose(seat);
    this.serving = this.eating = 0;
    this.quietUntil=0;
    for (const p of this.pokes){p.animation?.cancel();p.last=-Infinity;}
    for (const el of table().querySelectorAll(".ddz-retort"))el.remove();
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
    this.service.after(750, () => this.line(3 - seat, lines[this.id(3 - seat)].loss));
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
