// 英语乐园数据：26 个字母（字母名 / 自然拼读音 / 例词）+ 60 个入门单词（6 分类 × 10 词）

/**
 * 26 个字母：sound 为自然拼读音展示符号；example 为例词（同时用于点读和拼读音干扰）
 * say 为拼读音的 TTS 兜底文本（预编译 MP3 缺失时用，贴近纯音而非例词）
 */
export const LETTERS = [
  { u: 'A', l: 'a', sound: '/æ/',  say: 'ah',   example: 'apple',    zh: '苹果',   emoji: '🍎' },
  { u: 'B', l: 'b', sound: '/b/',  say: 'buh',  example: 'ball',     zh: '球',     emoji: '⚽' },
  { u: 'C', l: 'c', sound: '/k/',  say: 'kuh',  example: 'cat',      zh: '猫',     emoji: '🐱' },
  { u: 'D', l: 'd', sound: '/d/',  say: 'duh',  example: 'dog',      zh: '狗',     emoji: '🐶' },
  { u: 'E', l: 'e', sound: '/ɛ/',  say: 'eh',   example: 'egg',      zh: '鸡蛋',   emoji: '🥚' },
  { u: 'F', l: 'f', sound: '/f/',  say: 'fuh',  example: 'fish',     zh: '鱼',     emoji: '🐟' },
  { u: 'G', l: 'g', sound: '/g/',  say: 'guh',  example: 'girl',     zh: '女孩',   emoji: '👧' },
  { u: 'H', l: 'h', sound: '/h/',  say: 'huh',  example: 'hat',      zh: '帽子',   emoji: '👒' },
  { u: 'I', l: 'i', sound: '/ɪ/',  say: 'ih',   example: 'ice',      zh: '冰',     emoji: '🧊' },
  { u: 'J', l: 'j', sound: '/dʒ/', say: 'juh',  example: 'juice',    zh: '果汁',   emoji: '🧃' },
  { u: 'K', l: 'k', sound: '/k/',  say: 'kuh',  example: 'kite',     zh: '风筝',   emoji: '🪁' },
  { u: 'L', l: 'l', sound: '/l/',  say: 'luh',  example: 'lion',     zh: '狮子',   emoji: '🦁' },
  { u: 'M', l: 'm', sound: '/m/',  say: 'muh',  example: 'moon',     zh: '月亮',   emoji: '🌙' },
  { u: 'N', l: 'n', sound: '/n/',  say: 'nuh',  example: 'nose',     zh: '鼻子',   emoji: '👃' },
  { u: 'O', l: 'o', sound: '/ɔː/', say: 'aw',   example: 'orange',   zh: '橙子',   emoji: '🍊' },
  { u: 'P', l: 'p', sound: '/p/',  say: 'puh',  example: 'pig',      zh: '猪',     emoji: '🐷' },
  { u: 'Q', l: 'q', sound: '/kw/', say: 'kwuh', example: 'queen',    zh: '女王',   emoji: '👸' },
  { u: 'R', l: 'r', sound: '/r/',  say: 'ruh',  example: 'rabbit',   zh: '兔子',   emoji: '🐰' },
  { u: 'S', l: 's', sound: '/s/',  say: 'sss',  example: 'sun',      zh: '太阳',   emoji: '☀️' },
  { u: 'T', l: 't', sound: '/t/',  say: 'tuh',  example: 'tree',     zh: '树',     emoji: '🌳' },
  { u: 'U', l: 'u', sound: '/ʌ/',  say: 'uh',   example: 'umbrella', zh: '雨伞',   emoji: '☂️' },
  { u: 'V', l: 'v', sound: '/v/',  say: 'vuh',  example: 'violin',   zh: '小提琴', emoji: '🎻' },
  { u: 'W', l: 'w', sound: '/w/',  say: 'wuh',  example: 'water',    zh: '水',     emoji: '💧' },
  { u: 'X', l: 'x', sound: '/ks/', say: 'kss',  example: 'box',      zh: '盒子',   emoji: '📦' },
  { u: 'Y', l: 'y', sound: '/j/',  say: 'yuh',  example: 'yellow',   zh: '黄色',   emoji: '💛' },
  { u: 'Z', l: 'z', sound: '/z/',  say: 'zuh',  example: 'zebra',    zh: '斑马',   emoji: '🦓' },
];

/** 60 个入门单词：6 个分类 × 10 词（ipa 为美式音标，供展示） */
export const WORDS = {
  animal: { label: '动物 🐾', items: [
    { en: 'dog', zh: '小狗', emoji: '🐶', ipa: '/dɔːɡ/' },
    { en: 'cat', zh: '小猫', emoji: '🐱', ipa: '/kæt/' },
    { en: 'bird', zh: '小鸟', emoji: '🐦', ipa: '/bɜːrd/' },
    { en: 'fish', zh: '鱼', emoji: '🐟', ipa: '/fɪʃ/' },
    { en: 'panda', zh: '熊猫', emoji: '🐼', ipa: '/ˈpændə/' },
    { en: 'tiger', zh: '老虎', emoji: '🐯', ipa: '/ˈtaɪɡər/' },
    { en: 'monkey', zh: '猴子', emoji: '🐵', ipa: '/ˈmʌŋki/' },
    { en: 'elephant', zh: '大象', emoji: '🐘', ipa: '/ˈɛlɪfənt/' },
    { en: 'rabbit', zh: '兔子', emoji: '🐰', ipa: '/ˈræbɪt/' },
    { en: 'duck', zh: '鸭子', emoji: '🦆', ipa: '/dʌk/' },
  ] },
  fruit: { label: '水果 🍉', items: [
    { en: 'apple', zh: '苹果', emoji: '🍎', ipa: '/ˈæpl/' },
    { en: 'banana', zh: '香蕉', emoji: '🍌', ipa: '/bəˈnænə/' },
    { en: 'grape', zh: '葡萄', emoji: '🍇', ipa: '/ɡreɪp/' },
    { en: 'orange', zh: '橙子', emoji: '🍊', ipa: '/ˈɔːrɪndʒ/' },
    { en: 'pear', zh: '梨', emoji: '🍐', ipa: '/per/' },
    { en: 'peach', zh: '桃子', emoji: '🍑', ipa: '/piːtʃ/' },
    { en: 'watermelon', zh: '西瓜', emoji: '🍉', ipa: '/ˈwɔːtərmelən/' },
    { en: 'strawberry', zh: '草莓', emoji: '🍓', ipa: '/ˈstrɔːberi/' },
    { en: 'mango', zh: '芒果', emoji: '🥭', ipa: '/ˈmæŋɡoʊ/' },
    { en: 'lemon', zh: '柠檬', emoji: '🍋', ipa: '/ˈlemən/' },
  ] },
  color: { label: '颜色 🌈', items: [
    { en: 'red', zh: '红色', emoji: '🔴', ipa: '/rɛd/' },
    { en: 'blue', zh: '蓝色', emoji: '🔵', ipa: '/bluː/' },
    { en: 'green', zh: '绿色', emoji: '🟢', ipa: '/ɡriːn/' },
    { en: 'yellow', zh: '黄色', emoji: '🟡', ipa: '/ˈjeloʊ/' },
    { en: 'purple', zh: '紫色', emoji: '🟣', ipa: '/ˈpɜːrpl/' },
    { en: 'pink', zh: '粉色', emoji: '🌸', ipa: '/pɪŋk/' },
    { en: 'black', zh: '黑色', emoji: '⚫', ipa: '/blæk/' },
    { en: 'white', zh: '白色', emoji: '⚪', ipa: '/waɪt/' },
    { en: 'brown', zh: '棕色', emoji: '🟤', ipa: '/braʊn/' },
    { en: 'grey', zh: '灰色', emoji: '🌫️', ipa: '/ɡreɪ/' },
  ] },
  number: { label: '数字 🔢', items: [
    { en: 'one', zh: '一', emoji: '1️⃣', ipa: '/wʌn/' },
    { en: 'two', zh: '二', emoji: '2️⃣', ipa: '/tuː/' },
    { en: 'three', zh: '三', emoji: '3️⃣', ipa: '/θriː/' },
    { en: 'four', zh: '四', emoji: '4️⃣', ipa: '/fɔːr/' },
    { en: 'five', zh: '五', emoji: '5️⃣', ipa: '/faɪv/' },
    { en: 'six', zh: '六', emoji: '6️⃣', ipa: '/sɪks/' },
    { en: 'seven', zh: '七', emoji: '7️⃣', ipa: '/ˈsevn/' },
    { en: 'eight', zh: '八', emoji: '8️⃣', ipa: '/eɪt/' },
    { en: 'nine', zh: '九', emoji: '9️⃣', ipa: '/naɪn/' },
    { en: 'ten', zh: '十', emoji: '🔟', ipa: '/tɛn/' },
  ] },
  body: { label: '身体 🖐️', items: [
    { en: 'eye', zh: '眼睛', emoji: '👁️', ipa: '/aɪ/' },
    { en: 'ear', zh: '耳朵', emoji: '👂', ipa: '/ɪr/' },
    { en: 'nose', zh: '鼻子', emoji: '👃', ipa: '/noʊz/' },
    { en: 'mouth', zh: '嘴巴', emoji: '👄', ipa: '/maʊθ/' },
    { en: 'hand', zh: '手', emoji: '✋', ipa: '/hænd/' },
    { en: 'foot', zh: '脚', emoji: '🦶', ipa: '/fʊt/' },
    { en: 'arm', zh: '手臂', emoji: '💪', ipa: '/ɑːrm/' },
    { en: 'leg', zh: '腿', emoji: '🦵', ipa: '/lɛɡ/' },
    { en: 'finger', zh: '手指', emoji: '👆', ipa: '/ˈfɪŋɡər/' },
    { en: 'hair', zh: '头发', emoji: '💇', ipa: '/her/' },
  ] },
  family: { label: '家庭 👨‍👩‍👧', items: [
    { en: 'dad', zh: '爸爸', emoji: '👨', ipa: '/dæd/' },
    { en: 'mom', zh: '妈妈', emoji: '👩', ipa: '/mɑːm/' },
    { en: 'brother', zh: '哥哥/弟弟', emoji: '👦', ipa: '/ˈbrʌðər/' },
    { en: 'sister', zh: '姐姐/妹妹', emoji: '👧', ipa: '/ˈsɪstər/' },
    { en: 'grandpa', zh: '爷爷', emoji: '👴', ipa: '/ˈɡrænpɑː/' },
    { en: 'grandma', zh: '奶奶', emoji: '👵', ipa: '/ˈɡrænmɑː/' },
    { en: 'baby', zh: '宝宝', emoji: '👶', ipa: '/ˈbeɪbi/' },
    { en: 'family', zh: '家庭', emoji: '👪', ipa: '/ˈfæməli/' },
    { en: 'uncle', zh: '叔叔', emoji: '🧔', ipa: '/ˈʌŋkl/' },
    { en: 'aunt', zh: '阿姨', emoji: '👩‍🦰', ipa: '/ænt/' },
  ] },
};

/** 单词音频文件名（word-apple.mp3 等） */
export const wordFile = (en) => `word-${en}`;

/**
 * 词族拼词：尾音相同、只换首字母（自然拼读核心训练）
 * 每个词族 4 个单词，游戏时给出尾音 + 中文 + 发音，孩子挑首字母拼出单词
 */
export const FAMILIES = [
  { tail: 'at', items: [{ en: 'cat', zh: '猫' }, { en: 'hat', zh: '帽子' }, { en: 'bat', zh: '蝙蝠' }, { en: 'mat', zh: '垫子' }] },
  { tail: 'ig', items: [{ en: 'pig', zh: '猪' }, { en: 'big', zh: '大的' }, { en: 'dig', zh: '挖' }, { en: 'wig', zh: '假发' }] },
  { tail: 'op', items: [{ en: 'top', zh: '顶部' }, { en: 'hop', zh: '跳' }, { en: 'mop', zh: '拖把' }, { en: 'pop', zh: '砰' }] },
  { tail: 'un', items: [{ en: 'sun', zh: '太阳' }, { en: 'fun', zh: '有趣' }, { en: 'run', zh: '跑' }, { en: 'bun', zh: '小面包' }] },
  { tail: 'en', items: [{ en: 'ten', zh: '十' }, { en: 'pen', zh: '钢笔' }, { en: 'hen', zh: '母鸡' }, { en: 'men', zh: '男士们' }] },
  { tail: 'og', items: [{ en: 'dog', zh: '狗' }, { en: 'frog', zh: '青蛙' }, { en: 'log', zh: '木头' }, { en: 'fog', zh: '雾' }] },
];
