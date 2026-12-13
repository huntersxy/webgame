// 每组由一位牌友起话头，另一位接话。一次只聊一个话题。
const conversations = [
  ['今天的虾饺是不是少了一只？','它刚刚自愿跟我走了。'],
  ['老板说这壶是十年陈普洱。','怪不得，刚点的时候还是新茶。'],
  ['要不咱俩合伙开家茶楼？','你负责点菜，我负责吃垮它？'],
  ['刚才那只麻雀在窗边看了三局。','它在等我们改打麻将。'],
  ['你说鱼喝水会呛到吗？','你先把嘴里的茶咽下去再问！'],
  ['你打牌的时候怎么从来不眨眼？','眨了呀。趁你眨眼的时候。'],
  ['这桌子是不是有点斜？','难怪好牌全滑对面去了。'],
  ['我昨晚梦到自己手里四个王。','两副牌混一起了，醒醒。'],
  ['菠萝包里没菠萝，我能理解。','别问了，老婆饼里也没有。'],
  ['等会儿去江边散散步？','从这儿走到隔壁糖水铺也算吧？'],
  ['那边的叔叔怎么一直敲桌子？','人家在谢茶，你别跟着打拍子。'],
  ['我算了一下，这局胜率五成。','懂了，赢或者不赢。'],
  ['咱们是不是忘了件大事？','没忘，蛋挞给你留了半个。'],
  ['我刚学了句粤语，埋单！','好嘞！老板，她请客！'],
];

export class SmallTalk {
  private remaining:number[]=[];
  next(){
    if(!this.remaining.length)this.remaining=conversations.map((_,i)=>i);
    const [index]=this.remaining.splice(Math.floor(Math.random()*this.remaining.length),1);
    return conversations[index];
  }
}

export const touches=[
 {head:'头顶那个是呆毛，不是喷水开关！',hand:'哎呀，纸鲸鱼要游走了。',again:'还戳？当心涨潮！',back:'接招！鲸鱼喷水！',wake:'唔……靠岸了吗？',mark:'💦'},
 {head:'耳朵在收星星的信号呢。',hand:'这颗星星给你，只许一个愿哦。',again:'再戳就要掉星星啦！',back:'咻！流星反弹！',wake:'谁把月亮关了？',mark:'🌟'},
 {head:'花是真的，别摘。',hand:'别翻！这页有凶手的名字。',again:'记下了，第二次作案。',back:'啪。给你盖个调皮章！',wake:'我只是闭眼回忆上文。',mark:'戳'},
 {head:'角是凉的吧？夏天特别好用。',hand:'轻点，小冰团怕痒。',again:'你手指要结霜了哦。',back:'冰团，扑上去！',wake:'春天到了？这么快？',mark:'❄'},
 {head:'发簪歪了，你负责扶正？',hand:'想借扇子？先叫声姐姐。',again:'这可是另外的茶位费。',back:'送你一阵穿堂风！',wake:'谁在敲我的茶盏呀？',mark:'🍃'},
 {head:'嘘……耳朵会告状的。',hand:'叮铃！恭喜，你叫醒了一只猫。',again:'爪子已经准备好了。',back:'喵！这一下还给你。',wake:'让我再眯五……四分钟。',mark:'🐾'},
];

export function spring(actor:HTMLElement, side:number, strength:number){
  // 以桌沿为支点叠加弹性形变，避免打断出牌、倒茶或瘫坐的动作。
  return actor.animate([0, -1, .64, -.34, .18, -.06, 0].map((a,i)=>({
    offset:[0,.13,.32,.49,.66,.83,1][i],
    transform:`rotate(${a*side*strength*4}deg) scale(${1-a*strength*.105},${1+a*strength*.14})`,
  })),{duration:640,composite:'add',easing:'ease-out'});
}

export function counter(table:HTMLElement,seat:number,mark:string){
  const prop=document.createElement('i');
  prop.className='ddz-retort';
  prop.textContent=mark;
  prop.style.left=seat===1?'77%':'23%';
  table.append(prop);
  const dir=seat===1?-1:1;
  prop.animate([
    {transform:'scale(.25)',opacity:0},
    {transform:`translate(${dir*10}vw,-12dvh) scale(1.15) rotate(${dir*65}deg)`,opacity:1,offset:.43},
    {transform:`translate(${dir*27}vw,27dvh) scale(2.9) rotate(${dir*325}deg)`,opacity:1,offset:.83},
    {transform:`translate(${dir*27}vw,27dvh) scale(4) rotate(${dir*360}deg)`,opacity:0},
  ],{duration:780,easing:'ease-in'}).onfinish=()=>prop.remove();
}
