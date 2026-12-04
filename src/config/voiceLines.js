/**
 * ============================================================================
 * 语音台词与音频路径配置文件 (完全解耦)
 * ============================================================================
 * 【如何替换为你自己的音频文件】
 * 1. 将背景圣诞爵士音乐放入：public/audio/bgm_christmas_jazz.mp3
 * 2. 将壁炉柴火白噪音放入：public/audio/fireplace_loop.mp3
 * 3. 将语音文件放入：public/audio/voice/ 目录，对应下方 audioPath。
 *    （支持 .mp3 / .wav；若文件尚未放入，AudioManager 会自动按 durationFallback 展示字幕且不报错）
 */

export const AMBIENT_AUDIO_CONFIG = {
  bgm: {
    // [替换为你的圣诞爵士 BGM 路径]
    path: '/audio/bgm_christmas_jazz.mp3',
    baseVolume: 0.42,
  },
  fireplace: {
    // [替换为你的壁炉柴火白噪音路径]
    path: '/audio/fireplace_loop.mp3',
    baseVolume: 0.55,
  },
};

export const VOICE_LINES = {
  // 首次推门进入客厅
  WELCOME: [
    {
      id: 'welcome_01',
      speaker: '秦彻',
      text: '“外面雪下得这么急，还以为小狸花要迷路了。进来烤烤火——这棵树，留给你来折腾。”',
      audioPath: '/audio/voice/sylus_welcome_01.mp3', // [替换为实际语音文件]
      affectionDelta: 3,
      durationFallback: 5200,
    },
  ],

  // 1. 圣诞树装扮互动 (CHRISTMAS_TREE)
  CHRISTMAS_TREE: [
    {
      id: 'tree_01',
      speaker: '秦彻',
      text: '“红宝石配深墨绿……眼光不错。看来这间冷清的客厅，终于有了点过节的样子。”',
      audioPath: '/audio/voice/sylus_tree_01.mp3', // [替换为实际语音文件]
      affectionDelta: 4,
      durationFallback: 4800,
    },
    {
      id: 'tree_02',
      speaker: '秦彻',
      text: '“挂这么高，够不着就直说。过来，我托你一把——或者我替你挂。”',
      audioPath: '/audio/voice/sylus_tree_02.mp3', // [替换为实际语音文件]
      affectionDelta: 5,
      durationFallback: 4600,
    },
    {
      id: 'tree_03',
      speaker: '秦彻',
      text: '“暗金齿轮和红宝石星芒？哼，你倒是把我的喜好摸得一清二楚。”',
      audioPath: '/audio/voice/sylus_tree_03.mp3', // [替换为实际语音文件]
      affectionDelta: 5,
      durationFallback: 4500,
    },
  ],

  CHRISTMAS_TREE_FULL: [
    {
      id: 'tree_full_01',
      speaker: '秦彻',
      text: '“十五个挂点全满了。退后两步看看你的杰作——今年平安夜，你是这间屋子唯一的设计师。”',
      audioPath: '/audio/voice/sylus_tree_full.mp3', // [替换为实际语音文件]
      affectionDelta: 8,
      durationFallback: 5400,
    },
  ],

  // 圣诞树自下而上星光点亮仪式
  LIGHTING_CEREMONY: [
    {
      id: 'lighting_01',
      speaker: '秦彻',
      text: '“看好了，从树底升起的每一道星光，都是今晚为你点亮的平安夜。”',
      audioPath: '/audio/voice/sylus_lighting_01.mp3', // [替换为实际语音文件]
      affectionDelta: 6,
      durationFallback: 5400,
    },
  ],

  // 粒子圣诞树一键星河散开 / 汇聚互动
  TREE_SCATTER: [
    {
      id: 'tree_scatter_01',
      speaker: '秦彻',
      text: '“把整棵树拆成漫天星河？嗯……比规规矩矩摆在角落里，确实更有你的风格。”',
      audioPath: '/audio/voice/sylus_tree_scatter.mp3', // [替换为实际语音文件]
      affectionDelta: 5,
      durationFallback: 4800,
    },
  ],

  TREE_ASSEMBLE: [
    {
      id: 'tree_assemble_01',
      speaker: '秦彻',
      text: '“星辰归位。看来今晚的愿望，又要重新落回这棵树上了。”',
      audioPath: '/audio/voice/sylus_tree_assemble.mp3', // [替换为实际语音文件]
      affectionDelta: 4,
      durationFallback: 4400,
    },
  ],

  // 2. 梅菲斯特黑乌鸦互动 (MEPHISTO_RAVEN)
  MEPHISTO_RAVEN: [
    {
      id: 'raven_01',
      speaker: '梅菲斯特 · 秦彻',
      text: '“嘎——！”梅菲斯特抖了抖黑羽，猩红的眼瞳盯着你。秦彻低笑：“别惯着它，它昨天才顺走我一枚袖扣。”',
      audioPath: '/audio/voice/mephisto_01.mp3', // [替换为实际语音文件]
      affectionDelta: 4,
      durationFallback: 5200,
    },
    {
      id: 'raven_02',
      speaker: '秦彻',
      text: '“哟，连梅菲斯特都肯让你摸头了？看来在它心里，你的顺位已经排到我前面去了。”',
      audioPath: '/audio/voice/mephisto_02.mp3', // [替换为实际语音文件]
      affectionDelta: 5,
      durationFallback: 4900,
    },
  ],

  // 3. 树下黑金礼盒互动 (GIFT_BOX)
  GIFT_BOX: [
    {
      id: 'gift_01',
      speaker: '秦彻',
      text: '“丝绒盒里没有定时机关，放心拆吧。这颗鸽血红宝石算我盖的印记，以后走到哪儿都算我罩着。”',
      audioPath: '/audio/voice/sylus_gift_01.mp3', // [替换为实际语音文件]
      affectionDelta: 7,
      durationFallback: 5800,
    },
    {
      id: 'gift_02',
      speaker: '秦彻',
      text: '“喜欢吗？如果还不够，今晚 N109 区所有亮着灯的橱窗，你都可以随便挑。”',
      audioPath: '/audio/voice/sylus_gift_02.mp3', // [替换为实际语音文件]
      affectionDelta: 6,
      durationFallback: 5000,
    },
    {
      id: 'gift_03',
      speaker: '秦彻',
      text: '“这瓶陈年威士忌藏了很久，正好留到平安夜开封。今晚不许早退，陪我喝完。”',
      audioPath: '/audio/voice/sylus_gift_03.mp3', // [替换为实际语音文件]
      affectionDelta: 7,
      durationFallback: 5200,
    },
  ],

  // 4. 暖金冬夜烟花互动 (FIREWORK)
  FIREWORK: [
    {
      id: 'firework_01',
      speaker: '秦彻',
      text: '“连屋顶的烟花都点亮了？看够了记得回头——再漂亮的火光，也比不上你眼睛里映出来的这一刻。”',
      audioPath: '/audio/voice/sylus_firework_01.mp3', // [替换为实际语音文件]
      affectionDelta: 5,
      durationFallback: 5000,
    },
    {
      id: 'firework_02',
      speaker: '秦彻',
      text: '“圣诞快乐，小狸花。今晚的雪、酒、烟花，还有这整间屋子的时间，都归你。”',
      audioPath: '/audio/voice/sylus_firework_02.mp3', // [替换为实际语音文件]
      affectionDelta: 6,
      durationFallback: 5000,
    },
  ],

  // 5. 氛围模式切换语音
  MOOD_WARM: [
    {
      id: 'mood_warm_01',
      speaker: '秦彻',
      text: '“炭火烧得正稳。手还凉不凉？伸过来，我替你捂一会儿。”',
      audioPath: '/audio/voice/sylus_fire_mid.mp3', // [替换为实际语音文件]
      affectionDelta: 3,
      durationFallback: 4400,
    },
  ],

  MOOD_MIDNIGHT: [
    {
      id: 'mood_midnight_01',
      speaker: '秦彻',
      text: '“把灯暗下来也好，零点钟声响起之前，这样安静的光影最适合说些悄悄话。”',
      audioPath: '/audio/voice/sylus_fire_low.mp3', // [替换为实际语音文件]
      affectionDelta: 4,
      durationFallback: 4600,
    },
  ],

  // 6. 西侧枪械展示墙互动 (GUN_WALL)
  GUN_WALL: [
    {
      id: 'gun_wall_01',
      speaker: '秦彻',
      text: '“把这面墙当成圣诞橱窗？眼光倒是挑剔——那把定制手枪上的红丝带，算是今晚特许你系的。”',
      audioPath: '/audio/voice/sylus_gun_wall.mp3', // [替换为实际语音文件]
      affectionDelta: 5,
      durationFallback: 5000,
    },
  ],

  // 7. 北侧真火壁炉互动 (FIREPLACE)
  FIREPLACE: [
    {
      id: 'fireplace_01',
      speaker: '秦彻',
      text: '“火势再旺一点，这暖橘色的光映在你眼睛里，比酒杯里的威士忌还让人上头。”',
      audioPath: '/audio/voice/sylus_fireplace.mp3', // [替换为实际语音文件]
      affectionDelta: 4,
      durationFallback: 4800,
    },
  ],

  // 8. 东侧巴洛克沙发与黑胶墙互动 (EAST_LOUNGE)
  EAST_LOUNGE: [
    {
      id: 'east_lounge_01',
      speaker: '秦彻',
      text: '“黑胶唱片机就在旁边，想换哪首歌自己放上去——这整座顶层大厅，今晚只招待你。”',
      audioPath: '/audio/voice/sylus_lounge.mp3', // [替换为实际语音文件]
      affectionDelta: 5,
      durationFallback: 5200,
    },
  ],

  // 9. 用户放入自定义黑胶 BGM
  CUSTOM_BGM: [
    {
      id: 'custom_bgm_01',
      speaker: '秦彻',
      text: '“换上你自己挑的唱片了？嗯，旋律不错——今晚客厅的氛围，全听你的。”',
      audioPath: '/audio/voice/sylus_custom_bgm.mp3', // [替换为实际语音文件]
      affectionDelta: 5,
      durationFallback: 5000,
    },
  ],
};

// 圣诞树下礼盒拆出的 3 款高奢 2D 珠宝藏品图鉴
export const CHRISTMAS_GIFTS = [
  {
    id: 'ruby_pendant',
    tag: 'HIGH JEWELRY · 01 / 03',
    title: '巴洛克鸽血红宝石吊坠',
    image: '/textures/ornament_ruby_raw.jpg',
    description: '高折射祖母绿切割鸽血红宝石主石，由巴洛克雕花古金托座环抱，只配得上今晚最耀眼的人。',
    quote: '“盖了我的印记，以后走到哪儿都算我罩着。” —— 秦彻',
    voiceIndex: 0,
  },
  {
    id: 'velvet_gift',
    tag: 'NOIR ATELIER · 02 / 03',
    title: '黑金丝绒秘藏礼盒',
    image: '/textures/ornament_gift_raw.jpg',
    description: '暗夜黑丝绒与酒红缎面拼接高定礼盒，系以香槟金缎带，藏着 N109 区只属于你的平安夜特权。',
    quote: '“今晚 N109 区所有亮着灯的橱窗，你都可以随便挑。” —— 秦彻',
    voiceIndex: 1,
  },
  {
    id: 'clockwork_ruby',
    tag: 'N109 COLLECTOR · 03 / 03',
    title: '暗金机械红宝石挂坠',
    image: '/textures/ornament_gear_raw.jpg',
    description: '精密镂空古金发条齿轮嵌以深邃红宝石心核，滴答流转间，把今晚零点的钟声永远留住。',
    quote: '“今晚不许早退，这整间屋子的时间都归你。” —— 秦彻',
    voiceIndex: 2,
  },
];

// 拍立得纪念照随机圣诞寄语
export const POLAROID_QUOTES = [
  '“今晚的雪、壁炉的火，还有我，都归你。” —— 秦彻',
  '“圣诞快乐，我唯一纵容的猎手。” —— 秦彻',
  '“有你在，N109区的冬天从来不算冷。” —— 秦彻',
  '“限期永久的圣诞愿望，随时等你来兑现。” —— 秦彻',
  '“暗夜与暖光交汇之处，正好留给你。” —— 秦彻',
];
