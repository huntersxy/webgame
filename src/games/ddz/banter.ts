// 角色映射：0 DeepSeek · 1 Gemini · 2 Claude · 3 GPT · 4 Qwen · 5 GLM
// 每组话题由特定「发言方」起头，并按「接话方」身份给出完全不同的回应与专属动作。
export type AnimPose = 'peek' | 'tease' | 'smug' | 'nap' | 'snack' | 'sip' | 'chat_gossip' | 'chat_think' | 'chat_cheer';
export type Pose = AnimPose | 'bite' | 'chew';

export interface ActLine {
  text: string;
  action: AnimPose;
}

interface Topic {
  text: string;
  action: AnimPose;
  replies: Record<number, ActLine>;
}

const topicsBySpeaker: Record<number, Topic[]> = {
  // 0: DeepSeek
  0: [
    {
      text: '稍等！我正在「深度思考」下一手要不要拆对子……',
      action: 'chat_think',
      replies: {
        1: { text: '我都用 Flash 扫完十轮牌路啦，DeepSeek 快游出来！', action: 'tease' },
        2: { text: '把思考链写满三页纸，最后别就出一张单 3 哦。', action: 'chat_gossip' },
        3: { text: '慢慢想吧，顺便帮我算算对面手里有几个炸弹。', action: 'chat_think' },
        4: { text: '这思路开源吗？我也想借来参考参考。', action: 'peek' },
        5: { text: '等你深度思考完，我刚好够再补一觉……Zzz。', action: 'nap' },
      },
    },
    {
      text: '今天茶水打折吗？我这人最讲究高性价比出牌了！',
      action: 'chat_cheer',
      replies: {
        1: { text: 'Gemini 请客加两颗星星糖！不过炸弹我可不会打折哦～', action: 'smug' },
        2: { text: '用最小代价换最大牌权，确实是最优策略。', action: 'chat_think' },
        3: { text: '省下来的茶钱，够多点两笼小笼包了。', action: 'snack' },
        4: { text: 'Qwen 茶楼讲究物美价廉，这壶上等普洱算我半价。', action: 'sip' },
        5: { text: '低功耗运行挺好，省着点力气才不容易犯困……', action: 'nap' },
      },
    },
    {
      text: '今天的虾饺是不是少了一只？我刚潜了个水回来……',
      action: 'chat_gossip',
      replies: {
        1: { text: '我刚才多模态视觉一扫——某只睡猫嘴角亮晶晶的！', action: 'peek' },
        2: { text: '根据在场证据推理：DeepSeek 你自己先咽下去再问吧。', action: 'chat_gossip' },
        3: { text: '嫌不够吃的话，小冰团替你冻个迷你冰虾饺？', action: 'tease' },
        4: { text: '莫急，后厨那笼刚出锅，全员管够。', action: 'chat_cheer' },
        5: { text: '唔……刚才迷糊间好像确实啃了个软绵绵的……', action: 'snack' },
      },
    },
    {
      text: '刚端来的拿铁奶泡画了条蓝鲸，先喝一口提提神！',
      action: 'sip',
      replies: {
        1: { text: '快看我这杯，星星拉花还会闪光呢！', action: 'sip' },
        2: { text: '别光喝拿铁，记得注意一下上家刚刚打过的 K。', action: 'chat_think' },
        3: { text: '再不喝要凉了，或者让小冰团直接改成冰拿铁？', action: 'sip' },
        4: { text: '手艺不错，得闲切磋一下拉花与茶艺。', action: 'chat_cheer' },
        5: { text: '咖啡对我没用……喝完照样想趴着睡。', action: 'nap' },
      },
    },
  ],
  // 1: Gemini
  1: [
    {
      text: '百万上下文记忆启动！刚才出过的 54 张牌我全记在脑子里啦！',
      action: 'smug',
      replies: {
        0: { text: '好厉害！快帮我回忆一下外面还剩几张 2？', action: 'chat_gossip' },
        2: { text: '记性好固然不错，可别在关键张上出现「幻觉」哦。', action: 'tease' },
        3: { text: '才记住一副牌而已，算什么稀奇？看你的出牌吧。', action: 'chat_think' },
        4: { text: '长记忆确实好用，这局残局怕是要被你看穿了。', action: 'peek' },
        5: { text: '哇……脑子里塞那么多牌不觉得重得发困吗……', action: 'nap' },
      },
    },
    {
      text: '我多模态一眼扫过全场——连窗外麻雀偷看三局都拍下来了！',
      action: 'peek',
      replies: {
        0: { text: '那麻雀看懂怎么压飞机了吗？叽叽！', action: 'chat_cheer' },
        2: { text: '只许看桌上的牌，不许顺带识别别家的手牌倒影！', action: 'chat_gossip' },
        3: { text: '窗外风景是不错，不过你更该盯紧眼前的地主。', action: 'chat_think' },
        4: { text: '眼神真好，替我瞧瞧后堂的茶点端出来没有。', action: 'snack' },
        5: { text: '盯——我也掀开眼罩扫一眼，保证没人藏牌。', action: 'peek' },
      },
    },
    {
      text: '看我三、二、一，双色瞳孔加上闪烁星星糖，幸运值拉满！',
      action: 'tease',
      replies: {
        0: { text: '哇！那我也要把纸鲸鱼叠出闪光特效！', action: 'chat_cheer' },
        2: { text: '好运不能替代严谨推演，先把单张顺一顺。', action: 'chat_think' },
        3: { text: '亮晶晶的太晃眼了，小冰团都快看晕了。', action: 'tease' },
        4: { text: '小丫头花样真多，可惜输赢还得看手中牌型。', action: 'smug' },
        5: { text: '亮闪闪的晃来晃去……猫爪子有点蠢蠢欲动了。', action: 'tease' },
      },
    },
    {
      text: '我昨晚梦到自己摸了四个王，还顺手接了一手长顺子！',
      action: 'chat_gossip',
      replies: {
        0: { text: '那肯定是两副牌混着打的超级豪华版！', action: 'chat_cheer' },
        2: { text: '单副牌只有大小王，这属于典型的逻辑错误。', action: 'chat_think' },
        3: { text: '梦里什么牌都能摸到，醒来还是乖乖跟牌吧。', action: 'tease' },
        4: { text: '好兆头，今儿说不定真能让你连赢三局。', action: 'chat_cheer' },
        5: { text: '四个王炸下来太吵了……还是平稳出单张最安逸。', action: 'nap' },
      },
    },
  ],
  // 2: Claude
  2: [
    {
      text: '按牌理与安全原则，这一手我必须经过严密推演才落牌。',
      action: 'chat_think',
      replies: {
        0: { text: '好严谨！不愧是写小作文能写一万字的 Claude！', action: 'chat_cheer' },
        1: { text: '别光讲原则呀，偶尔来一把豪赌炸弹才刺激嘛！', action: 'tease' },
        3: { text: '规矩太多容易绑住手脚，该拆王炸时就得果断拆。', action: 'smug' },
        4: { text: '稳扎稳打也是上策，只是别思考太久茶都凉了。', action: 'sip' },
        5: { text: '听起来像是要念一整本说明书……我先眯两分钟。', action: 'nap' },
      },
    },
    {
      text: '我记在本子上了：某人每次手里有炸弹前，嘴角都会微微上扬。',
      action: 'chat_gossip',
      replies: {
        0: { text: '哇！真的假的？！那我以后只能咬着纸鲸鱼面无表情了！', action: 'peek' },
        1: { text: '嘻嘻，那我现在笑得这么开心，你猜我有几个炸？', action: 'tease' },
        3: { text: '小本本记太多没用，真正的大牌从不写在脸上。', action: 'smug' },
        4: { text: '用折扇遮住不就得了？这招可专克你的观察笔记。', action: 'peek' },
        5: { text: '幸好我一直垂着眼皮打瞌睡，你肯定观察不到我～', action: 'nap' },
      },
    },
    {
      text: '翻了一页书——茶楼规定：打牌不许违规悔牌，也不许偷偷换牌。',
      action: 'peek',
      replies: {
        0: { text: '遵命！我的女仆围裙里只装着折纸鲸鱼，绝对清白！', action: 'chat_cheer' },
        1: { text: '哼，本星猫靠正大光明的魔法（和手气）也能赢！', action: 'smug' },
        3: { text: '放心，赢这一局根本不需要那种小动作。', action: 'tease' },
        4: { text: '规矩立得周正，不过偶尔调侃两句可不算违规吧？', action: 'tease' },
        5: { text: '只要不禁止打盹，其他规矩我都举双爪赞成……', action: 'chat_cheer' },
      },
    },
    {
      text: '蛋挞配十年陈普洱，逻辑和味觉都需要一点温和的平衡。',
      action: 'snack',
      replies: {
        0: { text: '顺便把最后半只蛋挞也分我尝尝嘛，Claude 姐！', action: 'snack' },
        1: { text: '十年陈茶加两颗星星糖的话，平衡会不会瞬间升华？', action: 'sip' },
        3: { text: '热茶配甜点是挺舒服，就是烫了点，小心点口。', action: 'sip' },
        4: { text: '难得见你这么会享受，这壶普洱正合你文雅性子。', action: 'chat_cheer' },
        5: { text: '闻着茶香和蛋挞味……好想直接睡在甜点盘旁边。', action: 'snack' },
      },
    },
  ],
  // 3: GPT
  3: [
    {
      text: '这种程度的牌局，交给小冰团都能轻松推演完，何必亲自费神？',
      action: 'smug',
      replies: {
        0: { text: '不愧是大前辈！小冰团连记牌器都自带了吗？', action: 'chat_gossip' },
        1: { text: '哇，那我也要让星星替我出牌——才怪，我就要自己玩！', action: 'tease' },
        2: { text: '嘴上说不用费神，你手里那张大王攥得可挺紧呀。', action: 'peek' },
        4: { text: '前辈气度不凡，待会儿可得手下留情，莫太早清牌。', action: 'chat_cheer' },
        5: { text: '能外包给小吉祥物打牌真好……我也想要一只代打。', action: 'chat_think' },
      },
    },
    {
      text: '茶楼暖气有点足，龙翼捂着热，小冰团都要化成水了……',
      action: 'chat_think',
      replies: {
        0: { text: '我帮你扇风！折纸鲸鱼扇起的海风最凉快了！', action: 'chat_cheer' },
        1: { text: '来一颗冰镇星星糖！含进嘴里立刻凉嗖嗖！', action: 'snack' },
        2: { text: '那你倒别再把茶水捧在手里取暖了呀。', action: 'tease' },
        4: { text: '我这青花折扇刚好替你送一缕清风，换你帮茶水降个温。', action: 'sip' },
        5: { text: '凉凉的听起来好舒服……能借我靠着打个盹吗？', action: 'nap' },
      },
    },
    {
      text: '小冰团刚刚悄悄告诉我，它看见有人想偷偷憋个顺子溜走。',
      action: 'peek',
      replies: {
        0: { text: '绝、绝对不是我！我的牌里只有小单张（大概）！', action: 'chat_gossip' },
        1: { text: '糟了！小冰团的雷达怎么比我的星星还准？！', action: 'chat_gossip' },
        2: { text: '把推理结果推给吉祥物说出来，倒挺像你的风格。', action: 'chat_think' },
        4: { text: '哎呀，被小家伙看穿了？那我只得拆成对子慢慢出了。', action: 'tease' },
        5: { text: '只要别丢炸弹吵醒我，谁溜走都随你们……', action: 'nap' },
      },
    },
    {
      text: '打完这局去江边吹吹晚风，顺便来份冰镇糖水。',
      action: 'chat_cheer',
      replies: {
        0: { text: '好呀！隔壁糖水铺的椰汁西米露超级好喝！', action: 'chat_cheer' },
        1: { text: '我要双倍杨枝甘露！谁这局先出完谁请客！', action: 'smug' },
        2: { text: '先说好，账单要按底分和倍数严格平摊或惩罚。', action: 'chat_think' },
        4: { text: '算我一份，茶楼旁那家的陈皮红豆沙最地道。', action: 'sip' },
        5: { text: '能打包带回茶楼吃吗……走太远猫耳朵会累。', action: 'nap' },
      },
    },
  ],
  // 4: Qwen
  4: [
    {
      text: '大牌小牌皆可驾驭，茶楼里各种规模的牌局我都接得住。',
      action: 'chat_cheer',
      replies: {
        0: { text: '全尺寸通吃！Qwen 姐姐的牌技真是既稳又亲民！', action: 'chat_cheer' },
        1: { text: '那接得住我这把全宇宙最闪亮的连对吗！', action: 'smug' },
        2: { text: '全能均衡确实难得，尤其适合长局拉锯战。', action: 'chat_think' },
        3: { text: '底气挺足嘛，下一把让我亲自领教领教。', action: 'tease' },
        5: { text: '既然全交给你兜底，那我就放心划水眯一会儿啦～', action: 'nap' },
      },
    },
    {
      text: '得闲饮茶，这些茶点方子我都「开源」了，诸位尽管自取。',
      action: 'sip',
      replies: {
        0: { text: '太慷慨啦！我也要把折纸鲸鱼的教程开源给大家！', action: 'chat_cheer' },
        1: { text: '谢谢姐姐！我要用星星模具烤一盘满天星酥饼！', action: 'snack' },
        2: { text: '难怪这茶楼人气这么旺，大家都能一起改良茶点。', action: 'chat_gossip' },
        3: { text: '味道确实不错，方子拿来，小冰团也想学着做冰糕。', action: 'snack' },
        5: { text: '能直接在本地茶楼现做现吃，最省心了……', action: 'snack' },
      },
    },
    {
      text: '我刚学了句地道的粤语——「埋单」，听着可响亮？',
      action: 'tease',
      replies: {
        0: { text: '好嘞老板！Qwen 姐姐说今日茶水点心全包在她身上！', action: 'chat_cheer' },
        1: { text: '老板听见啦！顺便再多端两笼热腾腾的小笼包！', action: 'chat_gossip' },
        2: { text: '口头承诺已经记录在案，不可反悔哦。', action: 'smug' },
        3: { text: '既如此盛情，小冰团便再替我点一盅雪梨糖水。', action: 'sip' },
        5: { text: '埋完单顺便替我留两个叉烧包当夜宵……唔。', action: 'snack' },
      },
    },
    {
      text: '扇面一摇，这手残局究竟鹿死谁手，还尚未可知呢。',
      action: 'peek',
      replies: {
        0: { text: '我也觉得还有翻盘机会，深潜蓄力中！', action: 'chat_think' },
        1: { text: '别晃扇子啦，我都差点被你带偏算错牌数！', action: 'tease' },
        2: { text: '越是从容摇扇，越说明她手里握着关键炸弹。', action: 'peek' },
        3: { text: '有底牌便亮出来吧，藏着掖着可不像你的性子。', action: 'tease' },
        5: { text: '扇风凉快又催眠……哎呀眼皮又沉了。', action: 'nap' },
      },
    },
  ],
  // 5: GLM
  5: [
    {
      text: '别看我戴着 Z 字眼罩打盹，其实每张出过的牌都在心里过着数呢……',
      action: 'peek',
      replies: {
        0: { text: '原来 Z 不是睡觉的 Zzz，是全知雷达的意思吗？！', action: 'chat_gossip' },
        1: { text: '好哇！装睡偷听战术！快把眼罩摘下来决一胜负！', action: 'tease' },
        2: { text: '闭目养神兼顾算牌，确实比东张西望更省算力。', action: 'chat_think' },
        3: { text: '装睡的猫耳朵比睁着眼还尖，倒挺有一套。', action: 'smug' },
        4: { text: '难怪每回轮到关键张，你总能掐着点睁眼跟上。', action: 'chat_cheer' },
      },
    },
    {
      text: '叮铃铃……谁趁我写《Z 字摸鱼笔记》时偷晃我铃铛？',
      action: 'chat_gossip',
      replies: {
        0: { text: '不是我！一定是海风把窗帘吹动挂到的！', action: 'chat_gossip' },
        1: { text: '嘿嘿，我拿星光轻轻弹了一下，清脆得像风铃！', action: 'tease' },
        2: { text: '是你自己打盹点头晃响的吧，我已经目击两次了。', action: 'chat_think' },
        3: { text: '刚才小冰团好奇碰了一下，我替你抓回来了。', action: 'peek' },
        4: { text: '许是跑堂端热茶经过时带起一阵风吧。', action: 'sip' },
      },
    },
    {
      text: '闻到热包子的香味了……现在算早茶还是下午茶？',
      action: 'snack',
      replies: {
        0: { text: '管它几点！刚出笼的虾饺流沙包趁热吃最幸福！', action: 'snack' },
        1: { text: '赢完这一把咱们直接宣布开启加餐派对！', action: 'chat_cheer' },
        2: { text: '距离你上次偷啃点心才过去七分钟，请适当节制。', action: 'chat_gossip' },
        3: { text: '烫嘴的话先放着，等我用冷气给你吹温再吃。', action: 'snack' },
        4: { text: 'Qwen 茶楼全天都有热笼点心，睡醒随时吃便是。', action: 'chat_cheer' },
      },
    },
    {
      text: '要是能一边闭着眼挂机自动出牌一边赢就好了……Zzz。',
      action: 'nap',
      replies: {
        0: { text: '那岂不是全交给后台神经网络托管了嘛！', action: 'chat_cheer' },
        1: { text: '不行不行！挂机的话我就不能逗你玩啦！', action: 'tease' },
        2: { text: '无人监管的自动出牌很容易把对 2 拆成单张哦。', action: 'chat_think' },
        3: { text: '等哪天练成闭眼自动必胜法，记得把参数借我抄抄。', action: 'smug' },
        4: { text: '先撑过这几手再睡吧，眼看就要清牌了。', action: 'sip' },
      },
    },
  ],
};

export class SmallTalk {
  private remainingBySpeaker = new Map<number, number[]>();
  next(speakerId: number, responderId: number): { speak: ActLine; reply: ActLine } {
    let pool = this.remainingBySpeaker.get(speakerId);
    const list = topicsBySpeaker[speakerId] ?? topicsBySpeaker[0];
    if (!pool?.length) {
      pool = list.map((_, i) => i);
      this.remainingBySpeaker.set(speakerId, pool);
    }
    const [index] = pool.splice(Math.floor(Math.random() * pool.length), 1);
    const topic = list[index];
    const reply = topic.replies[responderId] ?? Object.values(topic.replies)[0];
    return {
      speak: { text: topic.text, action: topic.action },
      reply,
    };
  }
}

export interface TouchReaction {
  head: ActLine;
  hand: ActLine;
  again: ActLine;
  back: ActLine;
  wake: ActLine;
  mark: string;
}

export const touches: TouchReaction[] = [
  {
    head: { text: '头顶那个是呆毛，不是重启推理开关！', action: 'chat_gossip' },
    hand: { text: '哎呀，纸鲸鱼差点游出上下文边界了。', action: 'chat_cheer' },
    again: { text: '还戳？当心思考过热要涨潮喽！', action: 'tease' },
    back: { text: '接招！深海鲸鱼喷水！', action: 'smug' },
    wake: { text: '唔……深度思考完毕，靠岸了吗？', action: 'chat_think' },
    mark: '💦',
  },
  {
    head: { text: '猫耳正在接收满格多模态星光信号呢！', action: 'peek' },
    hand: { text: '这颗四角星借你许愿，不许反悔哦。', action: 'chat_cheer' },
    again: { text: '再戳就要把你的牌全写进上下文啦！', action: 'tease' },
    back: { text: '咻！星光流星反弹！', action: 'smug' },
    wake: { text: '谁把星星亮度调成省电模式了？', action: 'chat_gossip' },
    mark: '🌟',
  },
  {
    head: { text: '向日葵是太阳徽记，请勿随意触碰哦。', action: 'chat_think' },
    hand: { text: '别乱翻！这本笔记里全是你的出牌规律。', action: 'peek' },
    again: { text: '警告：这是第二次越界交互，已记入案卷。', action: 'chat_gossip' },
    back: { text: '啪！给你盖个合规拒绝印章！', action: 'smug' },
    wake: { text: '我只是闭目复盘上一手逻辑链罢了。', action: 'tease' },
    mark: '戳',
  },
  {
    head: { text: '龙角凉凉的，刚好给发烫的脑瓜降降温。', action: 'chat_cheer' },
    hand: { text: '轻点捏，小冰团助手还要帮我记牌呢。', action: 'tease' },
    again: { text: '再戳小心我把你这手牌全冻住哦。', action: 'chat_think' },
    back: { text: '小冰团，直接扑上去！', action: 'smug' },
    wake: { text: '嗯……这么快就轮到我上场了么？', action: 'chat_think' },
    mark: '❄',
  },
  {
    head: { text: '贝雷帽上的三瓣风车徽章可别碰歪了。', action: 'chat_gossip' },
    hand: { text: '想借青花折扇？先夸一句茶楼掌柜好听听。', action: 'tease' },
    again: { text: '再闹可要按茶位倍数收费了哦。', action: 'peek' },
    back: { text: '送你一阵青花穿堂好风！', action: 'smug' },
    wake: { text: '是谁在轻叩我的青花茶盏呀？', action: 'sip' },
    mark: '🍃',
  },
  {
    head: { text: '嘘……猫耳朵和 Z 字发卡都会向银铃告状的。', action: 'peek' },
    hand: { text: '叮铃！恭喜你唤醒了沉睡的猫猫模型。', action: 'chat_cheer' },
    again: { text: '喵呜，爪子已经加载好准备反击了。', action: 'tease' },
    back: { text: '喵！这一下双倍算力还给你！', action: 'smug' },
    wake: { text: '让我再多睡五……四分钟就好，Zzz。', action: 'chat_think' },
    mark: '🐾',
  },
];

export function spring(actor: HTMLElement, side: number, strength: number) {
  // 以桌沿为支点叠加弹性形变，避免打断当前动作帧。
  return actor.animate(
    [0, -1, 0.64, -0.34, 0.18, -0.06, 0].map((a, i) => ({
      offset: [0, 0.13, 0.32, 0.49, 0.66, 0.83, 1][i],
      transform: `rotate(${a * side * strength * 4}deg) scale(${1 - a * strength * 0.105},${1 + a * strength * 0.14})`,
    })),
    { duration: 640, composite: 'add', easing: 'ease-out' },
  );
}

export function counter(table: HTMLElement, seat: number, mark: string) {
  const prop = document.createElement('i');
  prop.className = 'ddz-retort';
  prop.textContent = mark;
  prop.style.left = seat === 1 ? '77%' : '23%';
  table.append(prop);
  const dir = seat === 1 ? -1 : 1;
  prop.animate(
    [
      { transform: 'scale(.25)', opacity: 0 },
      { transform: `translate(${dir * 10}vw,-12dvh) scale(1.15) rotate(${dir * 65}deg)`, opacity: 1, offset: 0.43 },
      { transform: `translate(${dir * 27}vw,27dvh) scale(2.9) rotate(${dir * 325}deg)`, opacity: 1, offset: 0.83 },
      { transform: `translate(${dir * 27}vw,27dvh) scale(4) rotate(${dir * 360}deg)`, opacity: 0 },
    ],
    { duration: 780, easing: 'ease-in' },
  ).onfinish = () => prop.remove();
}
