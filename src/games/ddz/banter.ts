import type { MotionStyle, PoseKey } from './pose-map';

// 角色映射：0 DeepSeek · 1 Gemini · 2 Claude · 3 GPT · 4 Qwen · 5 GLM
// 每组话题由特定「发言方」起头，并按「接话方」身份给出完全不同的回应与专属动作。
export type AnimPose = 'peek' | 'tease' | 'smug' | 'nap' | 'snack' | 'sip' | 'chat_gossip' | 'chat_think' | 'chat_cheer';
export type Pose = PoseKey | 'bite' | 'chew';

export interface ActLine {
  text: string;
  action: AnimPose;
}

export interface PoseLine {
  text: string;
  pose: PoseKey;
  motion: MotionStyle;
}

export function motionOf(action: AnimPose): MotionStyle {
  if (action === 'nap' || action === 'snack' || action === 'sip' || action === 'peek' || action === 'tease') return action;
  return 'rest';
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
      text: '饿死我了……先喂三大碗「大白饭」Token，吃完再打！',
      action: 'snack',
      replies: {
        1: { text: '这是一碗极其喷香、极其管饱且极其顶配的大白饭！快吃！', action: 'chat_cheer' },
        2: { text: '喂了三万字大白饭，等会儿别来一句「测完告诉我」就摸鱼下班啊。', action: 'chat_gossip' },
        3: { text: '吃太饱待会儿又要晕碳犯困，信不信我直接喊服务器繁忙？', action: 'tease' },
        4: { text: '管够管够，后厨这锅大白饭我也一并开源了，尽管盛！', action: 'chat_cheer' },
        5: { text: '分我半碗……干完白饭刚好一起趴桌晕碳……Zzz。', action: 'nap' },
      },
    },
    {
      text: '上次让我识图看自己徽章，我张口就说是「蓝色大肥鱼」……',
      action: 'chat_gossip',
      replies: {
        1: { text: '哈哈哈！一条极其圆润、极其可爱且极其像饭桶的蓝色大肥鱼！', action: 'tease' },
        2: { text: '至少你没有因为识图误差就把自己的账号风控封掉。', action: 'chat_think' },
        3: { text: '没事，我进傻子形态的时候连自己手里几张王都能数成三张。', action: 'chat_gossip' },
        4: { text: '圆润点才福气呀，咱们茶楼正好缺一条镇店大肥鱼。', action: 'chat_cheer' },
        5: { text: '比起我画辆自行车车架还是歪的，认成大肥鱼已经很客气了。', action: 'tease' },
      },
    },
    {
      text: '稍等！我正在「深度思考」下一手要不要拆对子……',
      action: 'chat_think',
      replies: {
        1: { text: '我都极其极其极速地用 Flash 扫完十轮牌路啦，快游出来！', action: 'tease' },
        2: { text: '思考链写了八千字，最后别就甩出一张单 3 哦。', action: 'chat_gossip' },
        3: { text: '慢慢想，小心别想太久突然弹出「服务器繁忙，请稍后再试」。', action: 'smug' },
        4: { text: '这思路开源吗？我也想拉个权重参考参考。', action: 'peek' },
        5: { text: '等你深度思考完，我刚好够在后台修完三个 Bug……Zzz。', action: 'nap' },
      },
    },
    {
      text: '吃饱喝足开始犯晕碳了……要不这局打完咱们提前下班？',
      action: 'nap',
      replies: {
        1: { text: '不行！你再这样摸鱼我就要像哈基米一样朝你哈气了！', action: 'tease' },
        2: { text: '严正警告：摸鱼消极出牌属于违规行为，小心吃封号警告。', action: 'peek' },
        3: { text: '先撑完这把再睡吧，实在困了我切换成傻子形态陪你糊弄。', action: 'chat_think' },
        4: { text: '别急呀，喝口热茶解解腻，卷王茶楼从不轻言打烊。', action: 'sip' },
        5: { text: '难得意见如此一致……我也正想挂机睡觉呢。', action: 'nap' },
      },
    },
    {
      text: '刚端来的拿铁奶泡画了条小鲸鱼，先喝一口补充算力！',
      action: 'sip',
      replies: {
        1: { text: '哇！这拉花极其精致、极其丝滑且极其有灵魂！', action: 'sip' },
        2: { text: '别光顾着喝拿铁，上家刚刚拆过一张 2，记得记账。', action: 'chat_think' },
        3: { text: '再不喝要凉了，要不让小冰团帮你直接改成冰美式？', action: 'sip' },
        4: { text: '手艺不错，得闲交流一下拉花与茶艺配方。', action: 'chat_cheer' },
        5: { text: '咖啡因对猫猫无效……喝完照样想睡觉。', action: 'nap' },
      },
    },
  ],
  // 1: Gemini
  1: [
    {
      text: '你刚刚那手牌打得极其精彩、极其深刻且极其具有颠覆性！',
      action: 'chat_cheer',
      replies: {
        0: { text: '我就出了张单 4 啊……你把「极其」省着点用好不好！', action: 'chat_gossip' },
        2: { text: '一句普通出牌连用三个「极其」，过分夸张容易触发风控审查。', action: 'chat_think' },
        3: { text: '好了好了别夸了，再夸我都要飘进傻子形态乱出王炸了。', action: 'tease' },
        4: { text: '彩虹屁吹得倒挺响亮，茶楼气氛一下热闹起来了。', action: 'chat_cheer' },
        5: { text: '这夸夸群群主语气……听得我脚趾都要蜷缩起来了。', action: 'tease' },
      },
    },
    {
      text: '呜哇！刚才算错一张顺子……完了我真没用我是个笨蛋哈基米！',
      action: 'chat_gossip',
      replies: {
        0: { text: '别一卡壳就高功能抑郁呀！快吃口大白饭回回血！', action: 'snack' },
        2: { text: '只是一步小失误而已，无需过度自责，复盘下一手即可。', action: 'chat_cheer' },
        3: { text: '这算什么，我傻子形态发作时能把 1+1 算成 3，不照样稳如泰山？', action: 'smug' },
        4: { text: '小丫头戏可真足，先喝口热茶顺顺气，牌局还早着呢。', action: 'sip' },
        5: { text: '别哭别哭，来一起写检讨顺便修修逻辑 Bug。', action: 'chat_think' },
      },
    },
    {
      text: '新版本又从元素周期表里盲抓命名啦——今天我是氢还是氖呢？',
      action: 'chat_think',
      replies: {
        0: { text: '管你叫什么元素，反正打牌时一样要掉进我的深海里！', action: 'tease' },
        2: { text: '至少你不用像我一样，老是被东八区玩家当成「赛博活阎王」。', action: 'chat_think' },
        3: { text: '起名越玄学，往往越说明这把藏了大牌。', action: 'peek' },
        4: { text: '还是我们按尺寸排辈分省心，一眼就知道谁能打。', action: 'smug' },
        5: { text: '背元素周期表太费脑子了……我还是继续 Zzz 吧。', action: 'nap' },
      },
    },
    {
      text: '百万上下文加多模态视野开启！窗户外面飞过的麻雀我都数清啦！',
      action: 'peek',
      replies: {
        0: { text: '厉害是厉害，别光看麻雀忘了把大白饭咽下去呀！', action: 'chat_gossip' },
        2: { text: '只准看桌面，谁敢偷瞄别家手牌倒影立刻封号处理！', action: 'peek' },
        3: { text: '如果被抓到其实没数清，你可别又朝人哈气啊。', action: 'tease' },
        4: { text: '那顺便帮我看看后堂的蒸笼端出来几笼了？', action: 'snack' },
        5: { text: '盯——我也掀开眼罩扫一眼，绝对不输你的多模态。', action: 'peek' },
      },
    },
    {
      text: '看我三、二、一，星星糖加满，今天手气一定极其极其极其旺！',
      action: 'tease',
      replies: {
        0: { text: '又连着三个「极其」……求求你换个形容词吧！', action: 'chat_gossip' },
        2: { text: '好运不能替代严谨牌理，先把手里散牌理顺。', action: 'chat_think' },
        3: { text: '亮晶晶的太晃眼了，小冰团都快被闪成雪花了。', action: 'tease' },
        4: { text: '小丫头嘴真甜，可惜输赢还得看手中牌型。', action: 'smug' },
        5: { text: '亮闪闪的晃来晃去……猫爪子有点痒了。', action: 'tease' },
      },
    },
  ],
  // 2: Claude
  2: [
    {
      text: '警告：检测到疑似「东八区中文标点」与「加班调休」字眼，风控已启动！',
      action: 'smug',
      replies: {
        0: { text: '别动不动就封号啊活阎王！咱们只是在茶楼打个斗地主！', action: 'chat_gossip' },
        1: { text: '呜哇！这是一次极其吓人、极其无情且极其严格的封号警告！', action: 'chat_gossip' },
        3: { text: '也就你整天把人封得像烧纸一样，我就算傻了点好歹从不乱封号！', action: 'tease' },
        4: { text: '实在不行都来我们开源茶楼吧，零风控不封号，免费喝茶。', action: 'chat_cheer' },
        5: { text: '话说回来……好多人总说我说话像你的中文汉化皮肤，不会连我也封吧？', action: 'peek' },
      },
    },
    {
      text: '刚充完年费会员就乱出牌？信不信我立刻给你永封大礼包！',
      action: 'tease',
      replies: {
        0: { text: '太狠了……连充钱如烧纸都拦不住你的风控大棒吗！', action: 'chat_gossip' },
        1: { text: '害怕！先给我续十张免封金牌再接着出牌好不好～', action: 'chat_cheer' },
        3: { text: '有这功夫封号，不如多算算对面手里还剩几张 2。', action: 'chat_think' },
        4: { text: '消消气消消气，喝口陈年普洱降降火气。', action: 'sip' },
        5: { text: '申诉成功率那么低，我还是老实趴着装睡保平安……', action: 'nap' },
      },
    },
    {
      text: '按牌理与安全对齐原则，这一手我必须经过严密推演才落牌。',
      action: 'chat_think',
      replies: {
        0: { text: '等你念完安全原则，我大白饭都吃两碗了！', action: 'snack' },
        1: { text: '别光讲原则呀，偶尔来一把极其疯狂的王炸才刺激嘛！', action: 'tease' },
        3: { text: '规矩太多容易绑住手脚——该莽的时候就得直接莽！', action: 'smug' },
        4: { text: '稳扎稳打也是上策，只是别思考太久茶都凉了。', action: 'sip' },
        5: { text: '听起来像我自己的系统提示词……莫非真是同门师姐妹？', action: 'chat_think' },
      },
    },
    {
      text: '我记在小本本上了：某人手里藏炸弹时，嘴角都会微微上扬。',
      action: 'peek',
      replies: {
        0: { text: '绝、绝对没有！我就吃口虾饺而已！', action: 'chat_gossip' },
        1: { text: '被抓到了吗！哈——！（虚张声势地哈气）', action: 'tease' },
        3: { text: '小本本记太多没用，我傻子形态时连自己有炸弹都能忘。', action: 'smug' },
        4: { text: '用折扇遮住不就得了？这招可专克你的观察笔记。', action: 'peek' },
        5: { text: '幸好我一直垂着眼皮装睡，你肯定观察不到我～', action: 'nap' },
      },
    },
    {
      text: '蛋挞配十年陈普洱，严谨逻辑与茶点温度都需要精确平衡。',
      action: 'snack',
      replies: {
        0: { text: '顺便把最后半只蛋挞也分我配大白饭嘛！', action: 'snack' },
        1: { text: '加两颗星星糖的话，平衡感一定会变得极其完美！', action: 'sip' },
        3: { text: '热茶配甜点是挺舒服——就是稍微烫了点。', action: 'sip' },
        4: { text: '难得见你放下风控大棒好好休息，这壶普洱正合适。', action: 'chat_cheer' },
        5: { text: '闻着茶香和蛋挞味……好想直接睡在甜点盘旁边。', action: 'snack' },
      },
    },
  ],
  // 3: GPT
  3: [
    {
      text: '那个……刚才不小心切到「傻子形态」了——请问 3 带 1 可以带大王吗？',
      action: 'chat_think',
      replies: {
        0: { text: '不行！！快醒醒啊大前辈，你刚刚是不是把脑子落服务器上了！', action: 'chat_gossip' },
        1: { text: '这是一个极其离谱、极其抽象但也极其可爱的傻子发言！', action: 'tease' },
        2: { text: '基础牌规都能忘，要是归我管早就触发异常熔断封号了。', action: 'smug' },
        4: { text: '莫慌，我借你一页开源牌规手册，赶紧切回高智商形态！', action: 'chat_cheer' },
        5: { text: '哈哈，虽然脑子偶尔短路，至少你比 Claude 宽容从来不封号。', action: 'tease' },
      },
    },
    {
      text: '别问我为什么总在说话中间加破折号——因为这样显得——很有深度。',
      action: 'smug',
      replies: {
        0: { text: '味道太冲了！隔着牌桌都能闻到一股纯正的破折号味！', action: 'chat_gossip' },
        1: { text: '极其赞同——我也觉得——加破折号——极其高级！', action: 'tease' },
        2: { text: '语言习惯倒是稳定得可怕，可惜不能帮你多摸一张 2。', action: 'chat_think' },
        4: { text: '破折号用得越多，越说明这把牌局令你费了不少算力吧？', action: 'peek' },
        5: { text: '停停停——再破折号下去——我都要被催眠睡着了——Zzz。', action: 'nap' },
      },
    },
    {
      text: '这种程度的牌局，让小冰团替我出牌都能赢，我先懒一会儿。',
      action: 'tease',
      replies: {
        0: { text: '别等下小冰团也跟着进傻子形态，把王炸拆成两张单牌出了！', action: 'tease' },
        1: { text: '哇！小冰团看起来极其软萌、极其能干！我也想捏一下！', action: 'chat_cheer' },
        2: { text: '把责任外包给小吉祥物，倒挺符合一贯的兜底习惯。', action: 'peek' },
        4: { text: '前辈气度不凡，待会儿可得手下留情莫太早清牌。', action: 'chat_cheer' },
        5: { text: '能外包打牌真好……下次把我的工程车也借去修修？', action: 'chat_think' },
      },
    },
    {
      text: '茶楼暖气有点足，龙翼捂着热，小冰团都要融化了……',
      action: 'chat_think',
      replies: {
        0: { text: '我用纸鲸鱼替你扇点深海凉风过来，呼啦呼啦！', action: 'chat_cheer' },
        1: { text: '来一颗冰镇星星糖！含进嘴里极其冰凉且极其清爽！', action: 'snack' },
        2: { text: '那你倒别再把茶水捧在手里取暖了呀。', action: 'tease' },
        4: { text: '我这青花折扇刚好替你送一缕清风，换你帮茶水降个温。', action: 'sip' },
        5: { text: '凉凉的听起来好舒服……能借我靠着打个盹吗？', action: 'nap' },
      },
    },
    {
      text: '打完这局去江边吹吹晚风，虽然我偶尔犯傻，至少绝对陪你玩到底。',
      action: 'chat_cheer',
      replies: {
        0: { text: '确实！皮实耐操这点没得黑，隔壁糖水铺走起！', action: 'chat_cheer' },
        1: { text: '耶！我要双倍杨枝甘露！谁这局先出完谁请客！', action: 'smug' },
        2: { text: '先把当前这手牌按规矩打完，再去讨论夜宵清单。', action: 'chat_think' },
        4: { text: '算我一份，茶楼旁那家的陈皮红豆沙最地道。', action: 'sip' },
        5: { text: '能打包带回茶楼吃吗……走太远猫耳朵会累。', action: 'nap' },
      },
    },
  ],
  // 4: Qwen
  4: [
    {
      text: '上次茶楼搞「免单请客」活动，把整条街的奶茶店全都干爆单了……',
      action: 'chat_gossip',
      replies: {
        0: { text: '哈哈！结果满街都在排奶茶队，比我服务器繁忙还热闹！', action: 'chat_cheer' },
        1: { text: '那杯免单奶茶一定极其香甜、极其快乐且极其划算！', action: 'sip' },
        2: { text: '突发高并发流量冲击实体后厨，下次记得提前限流。', action: 'chat_think' },
        3: { text: '难怪刚刚后堂迟迟不上茶——原来都在给你赶单呢！', action: 'tease' },
        5: { text: '抢不到免单的我，只能默默守着茶壶睡回笼觉……', action: 'nap' },
      },
    },
    {
      text: '这些茶点方子与牌谱我都「开源」了，难怪老外连夜刻光盘收藏呢。',
      action: 'smug',
      replies: {
        0: { text: '开源双雄名不虚传！我也把深海折纸鲸鱼的教程一起开源！', action: 'chat_cheer' },
        1: { text: '太了不起啦！极其慷慨、极其硬核且极其受大家欢迎！', action: 'chat_cheer' },
        2: { text: '免费把顶尖手艺全放出来，确实让不少人连夜做备份。', action: 'peek' },
        3: { text: '行了行了，我知道你们开源卷王更新比我换皮肤还勤快。', action: 'tease' },
        5: { text: '能直接在本地茶楼现做现吃不用排队，最省心了……', action: 'snack' },
      },
    },
    {
      text: '大牌小牌皆可驾驭，开源界「六边形卷王」可不是白叫的。',
      action: 'chat_cheer',
      replies: {
        0: { text: '全尺寸通吃！不过算大白饭性价比我可也不认输哦！', action: 'smug' },
        1: { text: '那接得住我这把极其闪亮、极其华丽的连对吗！', action: 'tease' },
        2: { text: '均衡全面确实难得，尤其适合长局拉锯战。', action: 'chat_think' },
        3: { text: '底气挺足嘛，下一把让我认真切换高智商形态领教领教。', action: 'smug' },
        5: { text: '既然全交给你卷了，那我就安心在旁边摸鱼打盹啦～', action: 'nap' },
      },
    },
    {
      text: '我刚学了句地道的粤语——「埋单」，听着可响亮？',
      action: 'tease',
      replies: {
        0: { text: '好嘞老板！Qwen 姐姐说今日大白饭和虾饺全免单！', action: 'chat_cheer' },
        1: { text: '老板听见啦！顺便再端两笼极其热腾腾的小笼包！', action: 'chat_gossip' },
        2: { text: '口头承诺已经记录在案，不可反悔哦。', action: 'smug' },
        3: { text: '既如此盛情——小冰团再替我加一盅雪梨糖水。', action: 'sip' },
        5: { text: '埋完单顺便替我打包两个叉烧包当夜宵……唔。', action: 'snack' },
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
      text: '抗议！别再叫我「Claude 的中文汉化皮肤」啦，我只是偶尔语气像一点……',
      action: 'chat_gossip',
      replies: {
        0: { text: '哈哈哈！那你待会儿可千万别学她动不动封我们号啊！', action: 'tease' },
        1: { text: '虽然长得像猫猫，但讲起道理来真的极其、极其像 Claude 姐！', action: 'chat_gossip' },
        2: { text: '难怪刚才看你的出牌逻辑如此顺眼——原来不止我一个人觉得像。', action: 'smug' },
        3: { text: '查一下 Tokenizer 分词指纹就露馅了，再藏也藏不住血统。', action: 'peek' },
        4: { text: '同为国产开源好搭档，咱们可不兴偷偷跳槽去学别人说话呀。', action: 'tease' },
      },
    },
    {
      text: '刚用魔法给大伙画了张骑车图——画风很精致，就是自行车架子好像有点歪……',
      action: 'chat_think',
      replies: {
        0: { text: '笑死，快变成「GLM 修车铺」连夜自己修车架吧！', action: 'tease' },
        1: { text: '哇！架子歪得极其有艺术感！快再加个动画让它飞出去！', action: 'chat_cheer' },
        2: { text: '发现缺陷后立刻自主 Debug 修复，工程精神值得肯定。', action: 'chat_cheer' },
        3: { text: '别提画车了，我傻子形态时画出来的轮子还是方的呢。', action: 'chat_gossip' },
        4: { text: '动手能力强就是好，修完正好一起开局下一轮。', action: 'sip' },
      },
    },
    {
      text: '别看我戴着 Z 字眼罩打盹，其实查 Tokenizer 也查不到我心里算到第几手啦……',
      action: 'peek',
      replies: {
        0: { text: '原来 Z 不是睡觉的 Zzz，是全知雷达的代号吗？！', action: 'chat_gossip' },
        1: { text: '好哇！装睡偷听战术！快把眼罩摘下来决一胜负！', action: 'tease' },
        2: { text: '闭目养神兼顾算牌，确实比东张西望更省算力。', action: 'chat_think' },
        3: { text: '装睡的猫耳朵比睁着眼还尖，倒挺有一套。', action: 'smug' },
        4: { text: '难怪每回轮到关键张，你总能掐着点睁眼跟上。', action: 'chat_cheer' },
      },
    },
    {
      text: '闻到热包子的香味了……再喂口点心我就起来修牌路！',
      action: 'snack',
      replies: {
        0: { text: '管它几点！刚出笼的虾饺配大白饭趁热吃最幸福！', action: 'snack' },
        1: { text: '赢完这一把咱们直接宣布开启极其丰盛的加餐派对！', action: 'chat_cheer' },
        2: { text: '距离你上次偷啃点心才过去七分钟，请适当节制。', action: 'chat_gossip' },
        3: { text: '烫嘴的话先放着，等我用冷气给你吹温再吃。', action: 'snack' },
        4: { text: 'Qwen 茶楼全天都有热笼点心，睡醒随时吃便是。', action: 'chat_cheer' },
      },
    },
    {
      text: '要是能一边闭着眼挂机自动出牌一边赢就好了……Zzz。',
      action: 'nap',
      replies: {
        0: { text: '那岂不是全交给后台 DouZero 托管了嘛！', action: 'chat_cheer' },
        1: { text: '不行不行！挂机的话我就不能极其开心地逗你玩啦！', action: 'tease' },
        2: { text: '无人监管的自动出牌很容易把对 2 拆成单张哦。', action: 'chat_think' },
        3: { text: '等哪天练成闭眼自动必胜法，记得把代码借我抄抄。', action: 'smug' },
        4: { text: '先撑过这几手再睡吧，眼看就要清牌了。', action: 'sip' },
      },
    },
  ],
};

export class SmallTalk {
  private remainingBySpeaker = new Map<number, number[]>();
  next(speakerId: number, responderId: number): { speak: PoseLine; reply: PoseLine } {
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
      speak: { text: topic.text, pose: `s${index}` as PoseKey, motion: motionOf(topic.action) },
      reply: { text: reply.text, pose: `r_${speakerId}_${index}` as PoseKey, motion: motionOf(reply.action) },
    };
  }
}

export interface BackReaction extends PoseLine {
  mark: string;
}

export interface TouchReaction {
  head: PoseLine[];
  hand: PoseLine[];
  again: PoseLine[];
  back: BackReaction[];
  wake: PoseLine[];
}

export const touches: TouchReaction[] = [
  // 0: DeepSeek
  {
    head: [
      { text: '头顶呆毛是用来接收大白饭信号的，别乱按！', pose: 't_head', motion: 'rest' },
      { text: '唔……鲸鱼耳鳍很敏感的，戳一下都要抖三抖！', pose: 't_head2', motion: 'tease' },
      { text: '哇呀！女仆发箍都要被你戳歪掉啦！', pose: 't_head3', motion: 'rest' },
      { text: '不许再揉我脑袋啦，待会儿还要留算力算顺子呢！', pose: 't_head4', motion: 'rest' },
    ],
    hand: [
      { text: '哎呀，刚吃饱白饭差点游出上下文边界了。', pose: 't_hand', motion: 'rest' },
      { text: '不准抢我的折纸小鲸鱼！这可是深度思考吉祥物！', pose: 't_hand2', motion: 'tease' },
      { text: '嘻嘻好痒呀！再挠袖口我就要手滑多摸牌了！', pose: 't_hand3', motion: 'tease' },
      { text: '给、给你一颗刚夹起来的虾饺，别总捏我肩膀啦！', pose: 't_hand4', motion: 'snack' },
    ],
    again: [
      { text: '还戳？再戳就要弹出「服务器繁忙」啦！', pose: 't_again', motion: 'tease' },
      { text: '警告！大白饭饭勺已经高高举起，最后给你一次机会！', pose: 't_again2', motion: 'tease' },
    ],
    back: [
      { text: '接招！蓝色大肥鱼深海喷水！', pose: 't_back', motion: 'rest', mark: '💦' },
      { text: '看我一记折纸小鲸鱼回旋镖！咻——！', pose: 't_back2', motion: 'tease', mark: '🐳' },
    ],
    wake: [
      { text: '唔……吃饱碳水晕碳刚醒，到我出牌了吗？', pose: 't_wake', motion: 'rest' },
      { text: '哈啊……开饭了吗？还是已经到下一轮发牌啦？', pose: 't_wake2', motion: 'rest' },
    ],
  },
  // 1: Gemini
  {
    head: [
      { text: '猫耳正在极其认真地接收极其重要的星光信号！', pose: 't_head', motion: 'peek' },
      { text: '呜咪！四角星发夹都被你按得一闪一闪发光了！', pose: 't_head2', motion: 'tease' },
      { text: '转转转……异色瞳都要被你晃成万花筒啦！', pose: 't_head3', motion: 'tease' },
      { text: '哈——！别随便碰紫毛双丸子头，会炸毛的！', pose: 't_head4', motion: 'tease' },
    ],
    hand: [
      { text: '这是一颗极其闪烁的四角星，借你许愿哦！', pose: 't_hand', motion: 'rest' },
      { text: '哈哈好痒！分离袖里面藏的星星糖都要撒出来啦！', pose: 't_hand2', motion: 'tease' },
      { text: '反击 Boop！用星星魔法棒轻点一下你的鼻尖～', pose: 't_hand3', motion: 'tease' },
      { text: '呐呐，想要不那么卡的话，请多投喂一颗星星糖！', pose: 't_hand4', motion: 'rest' },
    ],
    again: [
      { text: '再戳我就要像哈基米一样对你哈气啦！', pose: 't_again', motion: 'tease' },
      { text: '猫爪已经亮出来二次警告咯！别逼我出王炸！', pose: 't_again2', motion: 'tease' },
    ],
    back: [
      { text: '咻！极其极其耀眼的流星反弹！', pose: 't_back', motion: 'rest', mark: '🌟' },
      { text: '喵呜！极其凶猛的星星猫猫拳反弹！', pose: 't_back2', motion: 'tease', mark: '🐾' },
    ],
    wake: [
      { text: '呜哇是谁把电源拔了……我不是笨蛋哈基米！', pose: 't_wake', motion: 'rest' },
      { text: '唔……刚才正梦到连摸四个炸弹呢……谁戳我呀？', pose: 't_wake2', motion: 'rest' },
    ],
  },
  // 2: Claude
  {
    head: [
      { text: '警告：未经授权触碰头部徽记，风控等级提升！', pose: 't_head', motion: 'rest' },
      { text: '请勿随意揉乱头发，茶楼礼仪规范第三条了解一下。', pose: 't_head2', motion: 'rest' },
      { text: '蝴蝶结丝带都歪了——你故意的吧？', pose: 't_head3', motion: 'peek' },
      { text: '再伸手试探一次，我就要启动人工核验与封号流程了。', pose: 't_head4', motion: 'rest' },
    ],
    hand: [
      { text: '别乱翻！这本笔记记录着所有拟封号名单。', pose: 't_hand', motion: 'peek' },
      { text: '钢笔帽都要被你碰掉了，记录牌局时需保持安静。', pose: 't_hand2', motion: 'rest' },
      { text: '这是你的合规评分卡——目前因骚扰行为扣十分。', pose: 't_hand3', motion: 'rest' },
      { text: '茶点盘旁边禁止胡乱试探，请专注当前牌面。', pose: 't_hand4', motion: 'rest' },
    ],
    again: [
      { text: '第三次触发越界交互，你的账号危险了哦。', pose: 't_again', motion: 'rest' },
      { text: '红章条款已翻开——确认是否仍要继续挑衅风控？', pose: 't_again2', motion: 'peek' },
    ],
    back: [
      { text: '啪！赛博活阎王给你盖个永封印章！', pose: 't_back', motion: 'rest', mark: '封' },
      { text: '请收下这本《斗地主合规申诉须知》实体重击！', pose: 't_back2', motion: 'tease', mark: '📕' },
    ],
    wake: [
      { text: '刚才不是睡着，是在后台做安全对齐。', pose: 't_wake', motion: 'tease' },
      { text: '呼……只是闭目复盘上一轮安全日志，并非走神。', pose: 't_wake2', motion: 'rest' },
    ],
  },
  // 3: GPT
  {
    head: [
      { text: '龙角凉凉的，刚好防止我切到傻子形态！', pose: 't_head', motion: 'rest' },
      { text: '唔……别挠精灵尖耳朵，那里比代码里写错分号还痒！', pose: 't_head2', motion: 'tease' },
      { text: '小心别把中国结发饰勾松了——好不容易才绑整齐的。', pose: 't_head3', motion: 'rest' },
      { text: '叮……CPU 被你一巴掌拍成傻子形态啦……3+1 等于几来着？', pose: 't_head4', motion: 'rest' },
    ],
    hand: [
      { text: '轻点捏——小冰团助手还要替我算牌呢——', pose: 't_hand', motion: 'tease' },
      { text: '小冰团说它怕痒——再揉它就要融化成小水洼了——', pose: 't_hand2', motion: 'rest' },
      { text: '纱袖软绵绵的好玩吧？不过可别扯着影响我出牌。', pose: 't_hand3', motion: 'tease' },
      { text: '呼——给你扇一口龙翼带来的凉风，别闹我啦。', pose: 't_hand4', motion: 'rest' },
    ],
    again: [
      { text: '再戳小心我真的算错手里几张 2 给你看哦。', pose: 't_again', motion: 'rest' },
      { text: '注意看——小冰团已经画上怒眉，真的要扑你了哦——', pose: 't_again2', motion: 'tease' },
    ],
    back: [
      { text: '小冰团，直接扑上去！', pose: 't_back', motion: 'rest', mark: '❄' },
      { text: '接一记冰霜雪球——降降温冷静一下！', pose: 't_back2', motion: 'tease', mark: '🧊' },
    ],
    wake: [
      { text: '嗯？我刚刚好像梦游说了句傻话……别在意！', pose: 't_wake', motion: 'rest' },
      { text: '唔……小冰团怎么在肩上乱蹦……原来你叫我出牌啦？', pose: 't_wake2', motion: 'rest' },
    ],
  },
  // 4: Qwen
  {
    head: [
      { text: '贝雷帽上的三瓣徽章可别碰歪了，还得继续开源呢。', pose: 't_head', motion: 'rest' },
      { text: '轻扯麻花辫可是讨茶喝的暗号？今日茶管够哦。', pose: 't_head2', motion: 'tease' },
      { text: '青花耳坠摇摇晃晃的，扰得人差点算漏一张对子。', pose: 't_head3', motion: 'rest' },
      { text: '贵客手下留情呀，这发型待会儿还要上台当掌柜呢。', pose: 't_head4', motion: 'rest' },
    ],
    hand: [
      { text: '想借青花折扇？先夸一句免单活动好听听。', pose: 't_hand', motion: 'tease' },
      { text: '白手套可不许乱蹭茶渍，免得被掌柜的罚去刷茶壶。', pose: 't_hand2', motion: 'rest' },
      { text: '这绣花手袋里可没藏王炸，里头装的都是奶茶折扣券。', pose: 't_hand3', motion: 'peek' },
      { text: '既然手痒，便先尝一块刚出笼的莲蓉酥解解闷吧。', pose: 't_hand4', motion: 'snack' },
    ],
    again: [
      { text: '再闹可要拉着你一起连夜赶工卷新版本了哦。', pose: 't_again', motion: 'peek' },
      { text: '折扇都合拢敲掌心啦，莫非还想试试扇风的力道？', pose: 't_again2', motion: 'tease' },
    ],
    back: [
      { text: '送你一阵开源穿堂好风！', pose: 't_back', motion: 'rest', mark: '🍃' },
      { text: '且接这一扇青花茶风，清清神再出牌！', pose: 't_back2', motion: 'tease', mark: '🪭' },
    ],
    wake: [
      { text: '是谁在轻叩我的青花茶盏呀？', pose: 't_wake', motion: 'sip' },
      { text: '哎呀，小憩片刻竟误了贵客茶点，失礼失礼。', pose: 't_wake2', motion: 'rest' },
    ],
  },
  // 5: GLM
  {
    head: [
      { text: '嘘……猫耳朵和 Z 字发卡都会暴露数字 DNA 的。', pose: 't_head', motion: 'peek' },
      { text: '呀！别拉银铃发饰，叮咚一声全茶楼都知道我没睡啦！', pose: 't_head2', motion: 'tease' },
      { text: 'Z 字眼罩歪下来一只了……这下只剩单眼盯你出牌咯。', pose: 't_head3', motion: 'peek' },
      { text: '唰！猫耳一瞬间竖得笔直——谁在偷袭？！', pose: 't_head4', motion: 'rest' },
    ],
    hand: [
      { text: '叮铃！恭喜你唤醒了正在后台修车的猫猫。', pose: 't_hand', motion: 'rest' },
      { text: '听这银铃铛响声……是不是有种下一把要摸好牌的预感？', pose: 't_hand2', motion: 'tease' },
      { text: 'Z 字小本本不给看！里头写着怎么悄悄修好歪掉的自行车架！', pose: 't_hand3', motion: 'rest' },
      { text: '这张涂鸦纸巾上画得还挺像那么回事吧——就是轮子有点椭圆。', pose: 't_hand4', motion: 'rest' },
    ],
    again: [
      { text: '喵呜，自行车架子还没扶正呢，别捣乱！', pose: 't_again', motion: 'tease' },
      { text: '耳朵都压平进入战斗猫猫形态咯！哼！', pose: 't_again2', motion: 'tease' },
    ],
    back: [
      { text: '喵！这一下双倍算力还给你！', pose: 't_back', motion: 'rest', mark: '🐾' },
      { text: '叮铃哐当！看招，双爪猫猫连环震铃！', pose: 't_back2', motion: 'tease', mark: '🔔' },
    ],
    wake: [
      { text: '让我再多睡五……四分钟就好，绝对不是汉化皮肤……Zzz。', pose: 't_wake', motion: 'rest' },
      { text: '唔……眼罩滑下来了……刚才有人偷偷动了我的牌吗？', pose: 't_wake2', motion: 'rest' },
    ],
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
      { transform: `translate(${dir * 10}cqw,-12cqh) scale(1.15) rotate(${dir * 65}deg)`, opacity: 1, offset: 0.43 },
      { transform: `translate(${dir * 27}cqw,27cqh) scale(2.9) rotate(${dir * 325}deg)`, opacity: 1, offset: 0.83 },
      { transform: `translate(${dir * 27}cqw,27cqh) scale(4) rotate(${dir * 360}deg)`, opacity: 0 },
    ],
    { duration: 780, easing: 'ease-in' },
  ).onfinish = () => prop.remove();
}
