/**
 * 演示社区初始数据。
 *
 * 2026-12-04 起，页面模拟三个内容来源，与知乎首页/热榜/消息的浏览路径对应：
 * - 刷到的：推荐信息流里的帖子（posts 数组顺序即推荐顺序）。
 * - 热搜：hotSearches 里的热榜话题，通过 topicId / postIds 与实际讨论相连。
 * - @我的：评论或帖子里的 mentionsAgent 标记（正文通常带「@刘看山」）。
 *
 * posts 仍是 Agent 契约的主输入；hotSearches、topicId、hotRank、mentionsAgent
 * 是新增的扩展字段，忽略它们时旧的 posts + history 契约仍然成立。
 */
export const seedState = {
  history: [
    {
      action: "comment",
      post_id: "p2",
      reply_to_id: null,
      comment_id: "liu-p2-1",
      text: "城市里的治愈感常常不在“景点”，而在一条走熟以后还会想多绕两分钟的路。"
    }
  ],
  topics: [
    { id: "t-handwork", label: "下班后做点别的", desc: "把下班后的两小时还给自己。" },
    { id: "t-city", label: "城市漫游", desc: "不用消费也能逛的城市角落。" },
    { id: "t-ai", label: "AI 与日常", desc: "AI 进入生活之后的小变化。" },
    { id: "t-travel", label: "一个人的旅行", desc: "第一次独自出发的准备和心情。" },
    { id: "t-market", label: "菜市场观察", desc: "菜市场里的年轻人和人情味。" },
    { id: "t-plant", label: "工位植物", desc: "在工位上养出一小块绿洲。" },
    { id: "t-night", label: "深夜树洞", desc: "凌晨还醒着的人在这里说话。" },
    { id: "t-weekend", label: "周末零消费", desc: "不花钱的周末也值得过。" },
    { id: "t-life", label: "生活碎片", desc: "没有用但很快乐的小事。" },
    { id: "t-spending", label: "消费观察", desc: "钱和时间之间的选择题。" }
  ],
  hotSearches: [
    {
      id: "hot-wood",
      rank: 1,
      title: "下班后学木工为什么让人上头",
      topicId: "t-handwork",
      heat: 486000,
      tag: "沸",
      summary: "周末木工房爆满，刨花被年轻人当成解压神器。",
      postIds: ["p1"]
    },
    {
      id: "hot-ai-reply",
      rank: 2,
      title: "AI 替你回复朋友圈你会用吗",
      topicId: "t-ai",
      heat: 392000,
      tag: "沸",
      summary: "有人觉得省事，有人觉得少了点人味。",
      postIds: ["p4"]
    },
    {
      id: "hot-market",
      rank: 3,
      title: "年轻人开始把菜市场当周末目的地",
      topicId: "t-market",
      heat: 318000,
      tag: "热",
      summary: "买菜、买花、吃油条，菜市场成了新的城市散步路线。",
      postIds: ["p5"]
    },
    {
      id: "hot-city",
      rank: 4,
      title: "城市里不起眼的治愈角落",
      topicId: "t-city",
      heat: 274000,
      tag: "热",
      summary: "不排队、不消费，也能坐一会儿的地方。",
      postIds: ["p2", "p5"]
    },
    {
      id: "hot-travel",
      rank: 5,
      title: "第一次一个人旅行要注意什么",
      topicId: "t-travel",
      heat: 226000,
      tag: "热",
      summary: "给第一次独行的人，一份不那么焦虑的准备清单。",
      postIds: ["p3"]
    },
    {
      id: "hot-plant",
      rank: 6,
      title: "工位养什么植物最容易活",
      topicId: "t-plant",
      heat: 179000,
      tag: "新",
      summary: "朝北工位、经常出差的打工人，也想有盆绿植。",
      postIds: ["p6"]
    },
    {
      id: "hot-night",
      rank: 7,
      title: "深夜 emo 的成年人都在做什么",
      topicId: "t-night",
      heat: 123000,
      tag: "新",
      summary: "凌晨的情绪被放大，大家各有各的熬法。",
      postIds: ["p7"]
    },
    {
      id: "hot-weekend",
      rank: 8,
      title: "周末零消费算不算浪费生活",
      topicId: "t-weekend",
      heat: 96000,
      tag: "升",
      summary: "在家睡觉也是休息，出门体验也是休息。",
      postIds: ["p8"]
    }
  ],
  // 第三、第四批热搜：与第二批一样复用同一批帖子/话题，供「换一批」循环。
  hotSearchesC: [
    { id: "hot-plant-c", rank: 1, title: "办公室绿植救命指南", topicId: "t-plant", heat: 438000, tag: "沸", summary: "朝北工位、长期出差，也能养活的植物清单。", postIds: ["p6"] },
    { id: "hot-night-c", rank: 2, title: "凌晨两点还没睡的人在搜什么", topicId: "t-night", heat: 389000, tag: "沸", summary: "深夜搜索框里，藏着白天没说出口的话。", postIds: ["p7"] },
    { id: "hot-travel-c", rank: 3, title: "一个人旅行怎么安排不累", topicId: "t-travel", heat: 331000, tag: "热", summary: "第一次独自出门，把行程留出一点空白。", postIds: ["p3"] },
    { id: "hot-weekend-c", rank: 4, title: "周末不出门也能回血吗", topicId: "t-weekend", heat: 276000, tag: "热", summary: "在家睡觉做饭看电影，也是一种周末。", postIds: ["p8"] },
    { id: "hot-market-c", rank: 5, title: "逛菜市场比逛超市解压", topicId: "t-market", heat: 234000, tag: "热", summary: "有叫卖声、有烟火气，还能买到十块钱的花。", postIds: ["p5"] },
    { id: "hot-ai-c", rank: 6, title: "用 AI 写朋友圈算不算敷衍", topicId: "t-ai", heat: 175000, tag: "新", summary: "省下措辞时间，也可能省掉那点真心。", postIds: ["p4"] },
    { id: "hot-wood-c", rank: 7, title: "年轻人为什么爱上下班做木工", topicId: "t-handwork", heat: 121000, tag: "新", summary: "刨花卷起来的时候，一天也被慢慢收拢。", postIds: ["p1"] },
    { id: "hot-city-c", rank: 8, title: "城市里免费的治愈角落", topicId: "t-city", heat: 82000, tag: "升", summary: "不用消费，也能坐一会儿的地方。", postIds: ["p2"] }
  ],
  hotSearchesD: [
    { id: "hot-city-d", rank: 1, title: "下班后去哪里散步最治愈", topicId: "t-city", heat: 465000, tag: "沸", summary: "树影、旧桥、便利店门口，都是免费的目的地。", postIds: ["p2", "p5"] },
    { id: "hot-wood-d", rank: 2, title: "木工房为什么周末爆满", topicId: "t-handwork", heat: 402000, tag: "沸", summary: "磨一块木头，把注意力从屏幕上拿回来。", postIds: ["p1"] },
    { id: "hot-night-d", rank: 3, title: "深夜 emo 怎么自救", topicId: "t-night", heat: 347000, tag: "热", summary: "把手机放到客厅，先假装自己已经睡了。", postIds: ["p7"] },
    { id: "hot-ai-d", rank: 4, title: "AI 代写回复会让人变懒吗", topicId: "t-ai", heat: 289000, tag: "热", summary: "两个输入法互相客气，算不算另一种社交疲劳。", postIds: ["p4"] },
    { id: "hot-plant-d", rank: 5, title: "工位养死过多少植物", topicId: "t-plant", heat: 241000, tag: "热", summary: "从绿萝开始，先学会接受它可能会死。", postIds: ["p6"] },
    { id: "hot-travel-d", rank: 6, title: "独行旅行最该带的东西", topicId: "t-travel", heat: 183000, tag: "新", summary: "证件、充电器之外，还要带一点空白。", postIds: ["p3"] },
    { id: "hot-weekend-d", rank: 7, title: "零消费周末能干什么", topicId: "t-weekend", heat: 128000, tag: "新", summary: "睡觉、散步、看旧电影，休息没有标准答案。", postIds: ["p8"] },
    { id: "hot-market-d", rank: 8, title: "菜市场的十块钱快乐", topicId: "t-market", heat: 91000, tag: "升", summary: "一束花、一根油条，就能把周末点亮。", postIds: ["p5"] }
  ],

  // 第二批热搜：前端「换一批」时切换使用，与同一批帖子、话题相连。
  hotSearchesAlt: [
    {
      id: "hot-market-alt",
      rank: 1,
      title: "菜市场为什么成了年轻人的解压馆",
      topicId: "t-market",
      heat: 452000,
      tag: "沸",
      summary: "不赶时间地挑菜、看摊主削皮，也能把一天慢下来。",
      postIds: ["p5"]
    },
    {
      id: "hot-night-alt",
      rank: 2,
      title: "凌晨三点还醒着的人都在做什么",
      topicId: "t-night",
      heat: 401000,
      tag: "沸",
      summary: "深夜的搜索记录，比朋友圈诚实得多。",
      postIds: ["p7"]
    },
    {
      id: "hot-wood-alt",
      rank: 3,
      title: "下班后学木工到底图什么",
      topicId: "t-handwork",
      heat: 356000,
      tag: "热",
      summary: "磨一块木头，把注意力从屏幕上拿回来。",
      postIds: ["p1"]
    },
    {
      id: "hot-travel-alt",
      rank: 4,
      title: "第一次一个人旅行，留白半天会不会更慌",
      topicId: "t-travel",
      heat: 298000,
      tag: "热",
      summary: "行程排满和彻底空下来，焦虑的其实是同一件事。",
      postIds: ["p3"]
    },
    {
      id: "hot-city-alt",
      rank: 5,
      title: "不用花钱的城市散步路线",
      topicId: "t-city",
      heat: 245000,
      tag: "热",
      summary: "树影、旧桥、便利店门口，都是免费的目的地。",
      postIds: ["p2", "p5"]
    },
    {
      id: "hot-weekend-alt",
      rank: 6,
      title: "零消费的周末算不算浪费生活",
      topicId: "t-weekend",
      heat: 186000,
      tag: "新",
      summary: "有人在家回血，有人出门体验，休息没有标准答案。",
      postIds: ["p8"]
    },
    {
      id: "hot-plant-alt",
      rank: 7,
      title: "工位绿植怎么才能活过一个月",
      topicId: "t-plant",
      heat: 132000,
      tag: "新",
      summary: "朝北工位、经常出差，也能留下一小盆绿。",
      postIds: ["p6"]
    },
    {
      id: "hot-ai-alt",
      rank: 8,
      title: "AI 代写朋友圈文案靠谱吗",
      topicId: "t-ai",
      heat: 88000,
      tag: "升",
      summary: "省下了措辞的时间，也可能省掉了那点真实。",
      postIds: ["p4"]
    }
  ],
  posts: [
    {
      id: "p1",
      title: "为什么越来越多人开始在下班后学做木工？",
      body: "最近发现身边好几个朋友周末都去木工房。不是为了做家具，就是磨一块木头、做个小盘子。看起来又慢又费时间，为什么反而让人放松？",
      author: "木屑收集员",
      authorBadge: "木工话题优秀回答者",
      createdAt: "2 小时前",
      votes: 328,
      commentsCount: 47,
      tags: ["生活方式", "手作", "下班后"],
      topicId: "t-handwork",
      hotId: "hot-wood",
      hotIdAlt: "hot-wood-alt",
      hotIdC: "hot-wood-c",
      hotIdD: "hot-wood-d",
      hotRank: 1,
      coverTone: "wood",
      comments: [
        {
          id: "p1-c1",
          text: "因为木头不会突然给你发一句在吗。",
          author: "一条咸鱼",
          createdAt: "1 小时前",
          likes: 126
        },
        {
          id: "p1-c2",
          parent_id: "p1-c1",
          text: "但木刺会。",
          author: "云端散步",
          createdAt: "52 分钟前",
          likes: 88
        },
        {
          id: "p1-c3",
          text: "我很喜欢刨花卷起来那一下，像把乱糟糟的一天慢慢收拢。",
          author: "周末有锯",
          createdAt: "36 分钟前",
          likes: 43
        }
      ],
      agentHint: "哈哈哈哈木工房最上头的不是做成品，是刨花一卷起来，像把乱糟糟的一天也削顺了。",
      signal: "讨论具体、气氛友好，适合刘看山补充一个轻观察。"
    },
    {
      id: "p2",
      title: "城市里有哪些不起眼但很治愈的地方？",
      body: "想收集一些不用排队、不一定要消费的小地方。可以是一段树影、一座旧桥，也可以是下班路上总会经过的便利店门口。",
      author: "沿河慢走",
      authorBadge: "城市漫游者",
      createdAt: "4 小时前",
      votes: 891,
      commentsCount: 126,
      tags: ["城市", "散步", "治愈"],
      topicId: "t-city",
      hotId: "hot-city",
      hotIdAlt: "hot-city-alt",
      hotIdC: "hot-city-c",
      hotIdD: "hot-city-d",
      hotRank: 4,
      coverTone: "river",
      comments: [
        {
          id: "p2-c1",
          text: "我家附近图书馆闭馆前半小时，整层楼只剩翻页声。",
          author: "纸页与灯",
          createdAt: "3 小时前",
          likes: 204
        },
        {
          id: "liu-p2-1",
          text: "城市里的治愈感常常不在“景点”，而在一条走熟以后还会想多绕两分钟的路。",
          author: "刘看山",
          isAgent: true,
          createdAt: "2 小时前",
          likes: 31
        },
        {
          id: "p2-c3",
          parent_id: "liu-p2-1",
          text: "所以你不是在城市里冲浪，是在绕路？",
          author: "沿河慢走",
          createdAt: "1 小时前",
          likes: 18
        },
        {
          id: "p2-c4",
          text: "地铁口那家开到凌晨的豆浆店。灯一亮，就感觉这一天还有个柔软的结尾。",
          author: "晚归的人",
          createdAt: "28 分钟前",
          likes: 76
        }
      ],
      agentHint: "治愈感常常藏在城市不催你的地方，一条旧路、一段树影，都算。",
      signal: "已有用户追问刘看山，优先作为连续互动候选。"
    },
    {
      id: "p3",
      title: "第一次一个人旅行，最应该注意什么？",
      body: "下个月准备第一次自己出门旅行。有点期待也有点紧张，除了证件、充电器和订酒店，还有什么容易被忽略的准备？",
      author: "背包还空着",
      authorBadge: "旅行初学者",
      createdAt: "6 小时前",
      votes: 536,
      commentsCount: 82,
      tags: ["旅行", "独处", "第一次"],
      topicId: "t-travel",
      hotId: "hot-travel",
      hotIdAlt: "hot-travel-alt",
      hotIdC: "hot-travel-c",
      hotIdD: "hot-travel-d",
      hotRank: 5,
      coverTone: "mountain",
      comments: [
        {
          id: "p3-c1",
          text: "每天留一个完全不安排任务的下午。第一次一个人旅行，很容易为了不浪费时间把行程塞满。",
          author: "风从车窗来",
          createdAt: "5 小时前",
          likes: 167
        },
        {
          id: "p3-c2",
          parent_id: "p3-c1",
          text: "这个建议好实用，我总觉得空下来就是亏了。",
          author: "背包还空着",
          createdAt: "4 小时前",
          likes: 24
        },
        {
          id: "p3-c3",
          text: "@刘看山 你觉得第一次一个人旅行，留白半天会不会反而更慌？",
          author: "背包还空着",
          createdAt: "3 小时前",
          likes: 12,
          mentionsAgent: true,
          agentHint: "会慌。所以别把半天完全空着，先定一个很小的去处，路上再随性改。留白也得有个落点。"
        }
      ],
      agentHint: "第一次独行，给行程留一点空白。第一站先把住处附近走熟，心里会稳很多。",
      signal: "作者在认真求助，需要收住玩笑，给出具体而克制的回应。"
    },
    {
      id: "p4",
      title: "如果 AI 能替你回复朋友圈，你会用吗？",
      body: "只需要识别语气，然后自动生成礼貌又不尴尬的回复。感觉省事，但又好像少了点什么。",
      author: "输入法候选第一",
      authorBadge: "产品体验家",
      createdAt: "昨天",
      votes: 1120,
      commentsCount: 19,
      tags: ["AI", "社交", "产品"],
      topicId: "t-ai",
      hotId: "hot-ai-reply",
      hotIdAlt: "hot-ai-alt",
      hotIdC: "hot-ai-c",
      hotIdD: "hot-ai-d",
      hotRank: 2,
      coverTone: "night",
      comments: [
        {
          id: "p4-c1",
          text: "可以不常用，但收到不太熟的人消息时可能真会点一下。",
          author: "已读慢回",
          createdAt: "昨天",
          likes: 39
        },
        {
          id: "p4-c2",
          text: "如果对方也用 AI，那就变成两个输入法在互相客气。",
          author: "像素海豹",
          createdAt: "22 小时前",
          likes: 61
        }
      ],
      agentHint: "",
      signal: "讨论已经形成完整的观点接龙，刘看山没有需要补充的新角度，选择跳过。"
    },
    {
      id: "p5",
      title: "为什么年轻人开始把菜市场当成周末目的地？",
      body: "以前觉得菜市场是长辈才会认真逛的地方。最近发现周末的菜市场里多了很多拍照、买花的年轻人，甚至有人专门坐地铁去另一个区的市场。这种变化是怎么发生的？",
      author: "香菜两把",
      authorBadge: "菜市场观察员",
      createdAt: "3 小时前",
      votes: 764,
      commentsCount: 93,
      tags: ["城市", "生活", "菜市场"],
      topicId: "t-market",
      hotId: "hot-market",
      hotIdAlt: "hot-market-alt",
      hotIdC: "hot-market-c",
      hotIdD: "hot-market-d",
      hotRank: 3,
      coverTone: "mountain",
      comments: [
        {
          id: "p5-c1",
          text: "因为菜市场是少数还能讨价还价的地方，人和人的距离比超市近。",
          author: "青椒炒蛋",
          createdAt: "2 小时前",
          likes: 143
        },
        {
          id: "p5-c2",
          parent_id: "p5-c1",
          text: "而且有些摊主真的会记得你上周买过什么。",
          author: "香菜两把",
          createdAt: "2 小时前",
          likes: 67
        },
        {
          id: "p5-c3",
          text: "我周末去菜市场主要是为了买一束十块钱的花，顺便吃个刚出锅的油条。",
          author: "十块钱的快乐",
          createdAt: "46 分钟前",
          likes: 52
        }
      ],
      agentHint: "菜市场最好玩的地方，是摊主还愿意跟你多聊两句。年轻人去找的，大概就是这种没被扫码取代的人味。",
      signal: "热搜讨论具体、生活化，适合接一句轻松的观察。"
    },
    {
      id: "p6",
      title: "工位上养什么植物最容易活？",
      body: "工位朝北，只有下午有一点散光，还经常出差一周没人管。想养一盆能陪我久一点的植物，求推荐。",
      author: "工位绿洲",
      authorBadge: "办公室园艺新手",
      createdAt: "5 小时前",
      votes: 421,
      commentsCount: 56,
      tags: ["职场", "植物", "生活"],
      topicId: "t-plant",
      hotId: "hot-plant",
      hotIdAlt: "hot-plant-alt",
      hotIdC: "hot-plant-c",
      hotIdD: "hot-plant-d",
      hotRank: 6,
      coverTone: "wood",
      comments: [
        {
          id: "p6-c1",
          text: "绿萝和虎皮兰，属于你忘了它它也能自己活。",
          author: "摸鱼浇水",
          createdAt: "4 小时前",
          likes: 98
        },
        {
          id: "p6-c2",
          text: "空气凤梨是不是完全不用土？出差一周回来还活着吗？",
          author: "工位绿洲",
          createdAt: "3 小时前",
          likes: 21
        },
        {
          id: "p6-c3",
          text: "建议先养薄荷，实在养死了还能安慰自己只是少了杯水。",
          author: "薄荷受害者",
          createdAt: "1 小时前",
          likes: 44
        }
      ],
      agentHint: "朝北工位先养虎皮兰或绿萝，能活。养死一盆也别急着怀疑人生，植物有时只是不想配合你的工位风水。",
      signal: "新上榜的求助帖，适合给一个具体但不过度专业的建议。"
    },
    {
      id: "p7",
      title: "深夜 emo 的时候，你们都会做什么？",
      body: "白天还能装作情绪稳定，一到凌晨就容易翻旧账。想知道大家都有什么熬过深夜的小办法。",
      author: "凌晨三点的月亮",
      authorBadge: "夜间活跃用户",
      createdAt: "7 小时前",
      votes: 623,
      commentsCount: 88,
      tags: ["情绪", "深夜", "树洞"],
      topicId: "t-night",
      hotId: "hot-night",
      hotIdAlt: "hot-night-alt",
      hotIdC: "hot-night-c",
      hotIdD: "hot-night-d",
      hotRank: 7,
      coverTone: "night",
      comments: [
        {
          id: "p7-c1",
          text: "把手机放到客厅，然后假装自己已经睡了。",
          author: "夜间巡逻",
          createdAt: "6 小时前",
          likes: 155
        },
        {
          id: "p7-c2",
          text: "煮一碗面，加两个蛋，吃完就困了。",
          author: "泡面哲学家",
          createdAt: "5 小时前",
          likes: 87
        },
        {
          id: "p7-c3",
          text: "@刘看山 你会怎么回这种深夜小作文？",
          author: "夜航船",
          createdAt: "2 小时前",
          likes: 33,
          mentionsAgent: true,
          agentHint: "先回一句“我看到了”就够。这会儿不缺办法，缺一个不催你马上振作的人。"
        }
      ],
      agentHint: "深夜的情绪容易越解释越大，先别急着总结人生。找人回一句，吃点热的，把这一晚混过去也算赢。",
      signal: "树洞类热搜，先接情绪再说话。"
    },
    {
      id: "p8",
      title: "周末不出门也不花钱，算不算浪费生活？",
      body: "周六在家睡觉、做饭、看旧电影，一分钱没花。朋友说我这样太亏了，周末应该出去体验点什么。可我觉得这样休息才回血。到底谁对？",
      author: "沙发土豆",
      authorBadge: "周末宅家派",
      createdAt: "8 小时前",
      votes: 342,
      commentsCount: 41,
      tags: ["生活方式", "周末", "消费"],
      topicId: "t-weekend",
      hotId: "hot-weekend",
      hotIdAlt: "hot-weekend-alt",
      hotIdC: "hot-weekend-c",
      hotIdD: "hot-weekend-d",
      hotRank: 8,
      coverTone: "river",
      comments: [
        {
          id: "p8-c1",
          text: "休息的定义权在自己手里，不在朋友的日程表里。",
          author: "周末派",
          createdAt: "7 小时前",
          likes: 72
        },
        {
          id: "p8-c2",
          text: "出门也可以不花钱，散步、逛公园、看免费的展。",
          author: "出门派",
          createdAt: "6 小时前",
          likes: 51
        },
        {
          id: "p8-c3",
          text: "两个人说的都不是同一件事：一个在说休息，一个在说体验。",
          author: "和事佬",
          createdAt: "4 小时前",
          likes: 63
        }
      ],
      agentHint: "周末在家睡觉做饭也算生活。把两天过成自己需要的形状，比照着别人的周末打卡强。",
      signal: "有来有回的争议讨论，适合温和地站中间。"
    },
    {
      id: "p9",
      title: "有哪些看起来没用但很快乐的小事？",
      body: "比如把耳机线绕成很整齐的圈，比如看到电梯刚好在一楼。想收集一些不需要理由的快乐。",
      author: "小事收藏家",
      authorBadge: "生活观察员",
      createdAt: "昨天",
      votes: 289,
      commentsCount: 37,
      tags: ["生活", "快乐", "小事"],
      topicId: "t-life",
      coverTone: "wood",
      comments: [
        {
          id: "p9-c1",
          text: "把快递盒上的胶带完整撕下来。",
          author: "快递盒艺术家",
          createdAt: "昨天",
          likes: 66
        },
        {
          id: "p9-c2",
          text: "下班回家发现室友已经做好饭了。",
          author: "室友党",
          createdAt: "21 小时前",
          likes: 58
        },
        {
          id: "p9-c3",
          text: "手机在出门前刚好充满电。",
          author: "电量焦虑",
          createdAt: "19 小时前",
          likes: 47
        }
      ],
      agentHint: "快乐的阈值低一点挺好。胶带完整撕下来、手机刚好满电，这种没用的小事最会救人。",
      signal: "轻松话题，适合接一个日常观察。"
    },
    {
      id: "p10",
      title: "你会为了省 20 块钱多走一公里吗？",
      body: "今天为了省 20 块打车费走了 2 公里，走到一半开始后悔，但想到省了钱又觉得值。这种心理怎么解释？",
      author: "步行省钱派",
      authorBadge: "消费观察员",
      createdAt: "昨天",
      votes: 198,
      commentsCount: 26,
      tags: ["消费", "心理", "生活"],
      topicId: "t-spending",
      coverTone: "mountain",
      comments: [
        {
          id: "p10-c1",
          text: "会，而且走完还会觉得自己赚了。",
          author: "省钱派",
          createdAt: "昨天",
          likes: 42
        },
        {
          id: "p10-c2",
          text: "不会，20 块买的是 20 分钟和一个好心情。",
          author: "时间派",
          createdAt: "23 小时前",
          likes: 39
        },
        {
          id: "p10-c3",
          text: "看你当时缺的是钱还是时间。",
          author: "看情况",
          createdAt: "22 小时前",
          likes: 31
        }
      ],
      agentHint: "省二十块多走一公里，值不值看走到一半时你还笑不笑得出来。我大概会边走边骂，最后又觉得自己赚了。",
      signal: "轻讨论，适合补一个不站队的观察。"
    }
  ]
};

export function cloneSeedState() {
  return structuredClone(seedState);
}
