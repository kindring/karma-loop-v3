import type { HabitIconId } from '../../types/domain'
import type {
  ArtPackManifest,
  AssetDeliveryStatus,
  LifeCatalogCoverageReport,
  LifeSemanticAssetDefinition,
  LifeSemanticCategoryId,
  LifeSemanticCategoryMeta,
} from './types'

/**
 * AA2-002: 12 Life Semantic Categories (completely independent of any specific Art Pack).
 */
export const LIFE_SEMANTIC_CATEGORIES: readonly LifeSemanticCategoryMeta[] = [
  { id: 'learning', label: '学习阅读', description: '阅读、笔记、背单词、课程与自习' },
  { id: 'diet', label: '饮食健康', description: '喝水、三餐、水果、热茶与营养补剂' },
  { id: 'fitness', label: '运动身体', description: '散步跑步、瑜伽拉伸、力量、骑行与有氧' },
  { id: 'sleep', label: '作息休息', description: '早睡早起、午休、泡脚与睡前放松' },
  { id: 'creative', label: '艺术创作', description: '绘画、乐器、摄影、写作与手作' },
  { id: 'work', label: '工作专注', description: '番茄专注、编程、待办计划与整理收件箱' },
  { id: 'order', label: '生活秩序', description: '整理房间、洗漱护肤、衣物与做饭' },
  { id: 'mind', label: '内在情绪', description: '冥想呼吸、情绪觉察、晒太阳与放松' },
  { id: 'social', label: '关系陪伴', description: '联系家人朋友、陪伴宠物与家庭时光' },
  { id: 'finance', label: '财务消费', description: '存钱储蓄、记账复盘、预算与带饭' },
  { id: 'nature', label: '自然成长', description: '照料绿植、自然观察与户外感受四季' },
  { id: 'decor', label: '自由装饰', description: '完整保留原有 8 款花朵、小熊、小兔与星月图标' },
] as const

/**
 * AA2-002: 74 Selectable Static Life & Decor Semantics
 * - 24 P0 high-frequency everyday objects (priority: 'p0')
 * - 42 P1 extended everyday objects (priority: 'p1')
 * - 8 built-in official free-decoration icons mapped 1:1 to legacy HabitIconId (priority: 'builtin')
 */
export const LIFE_SEMANTIC_CATALOG: readonly LifeSemanticAssetDefinition[] = [
  // 1. 学习阅读 (learning: 3 P0 + 3 P1)
  {
    id: 'life.book_open',
    label: '翻开的书',
    lifeCategory: 'learning',
    keywords: ['阅读', '读书', '看书', '晨读', '书本', '文学', '小说', 'book', 'read'],
    selectable: true,
    priority: 'p0',
    fallbackIconId: 'flower-pink',
    linkedGrowthId: 'habit.reading',
    description: '日常阅读、晨读或睡前看书的身份物件',
    promptSubject: 'an open linen-bound storybook with warm cream pages and a soft coral ribbon bookmark',
  },
  {
    id: 'life.notebook_pen',
    label: '笔记本与钢笔',
    lifeCategory: 'learning',
    keywords: ['笔记', '复盘', '写字', '日记', '摘抄', '练字', '总结', 'notebook', 'write'],
    selectable: true,
    priority: 'p0',
    fallbackIconId: 'flower-pink',
    linkedGrowthId: 'habit.reading',
    description: '记笔记、每日复盘或手账书写',
    promptSubject: 'a cream grid pocket notebook resting beside a warm wooden fountain pen',
  },
  {
    id: 'life.flashcards',
    label: '单词记忆卡',
    lifeCategory: 'learning',
    keywords: ['背单词', '英语', '外语', '单词', '口语', '日语', '语言', '记忆', 'english'],
    selectable: true,
    priority: 'p0',
    fallbackIconId: 'flower-blue',
    linkedGrowthId: 'habit.reading',
    description: '外语单词记忆与碎片学习',
    promptSubject: 'a neat fan of pastel cream study flashcards held together by a brass binder ring',
  },
  {
    id: 'life.headphones_study',
    label: '学习耳机',
    lifeCategory: 'learning',
    keywords: ['播客', '听力', '网课', '听书', '有声书', '课程', 'podcast'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'flower-blue',
    linkedGrowthId: 'habit.reading',
    description: '听播客、网课或外语听力训练',
  },
  {
    id: 'life.graduation_cap',
    label: '备考书签',
    lifeCategory: 'learning',
    keywords: ['备考', '刷题', '考证', '考研', '学习', '复习', 'exam'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'flower-purple',
    linkedGrowthId: 'habit.reading',
    description: '备考刷题与阶段考试复习',
  },
  {
    id: 'life.library_lamp',
    label: '书桌自习灯',
    lifeCategory: 'learning',
    keywords: ['自习', '晚读', '深度学习', '功课', '作业'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'star-gold',
    linkedGrowthId: 'habit.reading',
    description: '安静书桌自习与晚间学习',
  },

  // 2. 饮食健康 (diet: 3 P0 + 3 P1)
  {
    id: 'life.water_glass',
    label: '柠檬温水杯',
    lifeCategory: 'diet',
    keywords: ['喝水', '饮水', '温水', '补水', '水杯', '八杯水', 'water', 'drink'],
    selectable: true,
    priority: 'p0',
    fallbackIconId: 'flower-blue',
    linkedGrowthId: 'habit.hydration',
    description: '每日足量饮水与补水习惯',
    promptSubject: 'a clear glass tumbler of fresh water with a bright yellow lemon slice and two mint leaves',
  },
  {
    id: 'life.healthy_bowl',
    label: '轻食暖餐碗',
    lifeCategory: 'diet',
    keywords: ['好好吃饭', '早餐', '健康餐', '蔬菜', '轻食', '减脂餐', '按时吃饭', '三餐', 'diet'],
    selectable: true,
    priority: 'p0',
    fallbackIconId: 'flower-orange',
    linkedGrowthId: 'growth.generic',
    description: '规律三餐、吃早餐与均衡蔬菜饮食',
    promptSubject: 'a warm ceramic bowl filled with fresh leafy greens, avocado slices, soft egg and cherry tomatoes',
  },
  {
    id: 'life.apple_fruit',
    label: '新鲜苹果',
    lifeCategory: 'diet',
    keywords: ['水果', '苹果', '吃水果', '维C', '蔬果', 'fruit'],
    selectable: true,
    priority: 'p0',
    fallbackIconId: 'flower-pink',
    linkedGrowthId: 'growth.generic',
    description: '每天一份新鲜水果补充维生素',
    promptSubject: 'a rosy warm-red apple with a tiny sage green leaf still attached to the stem',
  },
  {
    id: 'life.tea_cup',
    label: '热茶杯',
    lifeCategory: 'diet',
    keywords: ['喝茶', '泡茶', '养生茶', '花茶', '绿茶', '茶饮', 'tea'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'flower-blue',
    linkedGrowthId: 'habit.hydration',
    description: '泡一杯温热清茶替代含糖饮料',
  },
  {
    id: 'life.coffee_drip',
    label: '手冲咖啡',
    lifeCategory: 'diet',
    keywords: ['咖啡', '戒奶茶', '少糖', '控糖', '无糖', 'coffee'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'bear-yellow',
    description: '控糖、戒奶茶或手冲咖啡仪式',
  },
  {
    id: 'life.vitamin_bottle',
    label: '营养素瓶',
    lifeCategory: 'diet',
    keywords: ['维生素', '吃药', '补剂', '鱼油', '钙片', '保健', '益生菌'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'flower-orange',
    description: '按时补充维生素或日常营养素',
  },

  // 3. 运动身体 (fitness: 3 P0 + 3 P1)
  {
    id: 'life.sneaker',
    label: '帆布跑鞋',
    lifeCategory: 'fitness',
    keywords: ['散步', '跑步', '快走', '走路', '步数', '慢跑', '出门', '运动', 'walk', 'run'],
    selectable: true,
    priority: 'p0',
    fallbackIconId: 'flower-orange',
    linkedGrowthId: 'growth.generic',
    description: '出门散步、慢跑或每日步数目标',
    promptSubject: 'a cozy peach-coral canvas running sneaker with cream rubber sole and soft laces',
  },
  {
    id: 'life.yoga_mat',
    label: '卷起的瑜伽垫',
    lifeCategory: 'fitness',
    keywords: ['瑜伽', '拉伸', '普拉提', '体态', '肩颈', '核心', '跟练', 'yoga', 'stretch'],
    selectable: true,
    priority: 'p0',
    fallbackIconId: 'flower-purple',
    linkedGrowthId: 'growth.generic',
    description: '瑜伽、肩颈拉伸或居家普拉提',
    promptSubject: 'a rolled sage-green yoga mat tied neatly with a soft cotton strap',
  },
  {
    id: 'life.dumbbell',
    label: '小哑铃',
    lifeCategory: 'fitness',
    keywords: ['健身', '力量', '撸铁', '哑铃', '俯卧撑', '深蹲', '锻炼', 'workout'],
    selectable: true,
    priority: 'p0',
    fallbackIconId: 'flower-blue',
    linkedGrowthId: 'growth.generic',
    description: '力量训练、居家哑铃或体能锻炼',
    promptSubject: 'a friendly pair of rounded soft terracotta-coral hand dumbbells',
  },
  {
    id: 'life.bicycle',
    label: '单车',
    lifeCategory: 'fitness',
    keywords: ['骑行', '骑车', '单车', '自行车', 'bike'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'flower-orange',
    linkedGrowthId: 'growth.generic',
    description: '户外骑行或绿色通勤',
  },
  {
    id: 'life.swim_goggles',
    label: '泳镜',
    lifeCategory: 'fitness',
    keywords: ['游泳', '泳池', '有氧', 'swim'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'flower-blue',
    linkedGrowthId: 'growth.generic',
    description: '游泳与水中舒缓运动',
  },
  {
    id: 'life.jump_rope',
    label: '木柄跳绳',
    lifeCategory: 'fitness',
    keywords: ['跳绳', '燃脂', '热身', '跳操', '有氧'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'flower-orange',
    linkedGrowthId: 'growth.generic',
    description: '轻快跳绳或有氧热身',
  },

  // 4. 作息休息 (sleep: 2 P0 + 4 P1)
  {
    id: 'life.lamp_warm',
    label: '晚间暖台灯',
    lifeCategory: 'sleep',
    keywords: ['早睡', '睡觉', '放下手机', '熄灯', '熬夜', '睡前', '作息', '23点', 'sleep'],
    selectable: true,
    priority: 'p0',
    fallbackIconId: 'moon-blue',
    linkedGrowthId: 'growth.generic',
    description: '按时早睡、睡前放下手机与晚间减速',
    promptSubject: 'a cozy honey-yellow bedside table lamp with terracotta base and soft warm light glow',
  },
  {
    id: 'life.alarm_clock',
    label: '圆润小闹钟',
    lifeCategory: 'sleep',
    keywords: ['早起', '起床', '闹钟', '晨间', '规律作息', '不赖床', 'morning'],
    selectable: true,
    priority: 'p0',
    fallbackIconId: 'star-gold',
    linkedGrowthId: 'growth.generic',
    description: '规律早起、清爽开启早晨',
    promptSubject: 'a rounded pastel-sage twin-bell analog alarm clock without any digits or text',
  },
  {
    id: 'life.sleep_mask',
    label: '柔软眼罩',
    lifeCategory: 'sleep',
    keywords: ['午休', '午睡', '小憩', '闭目养神', '休息'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'moon-blue',
    description: '午间小憩与护眼放松',
  },
  {
    id: 'life.pillow_cloud',
    label: '云朵枕头',
    lifeCategory: 'sleep',
    keywords: ['睡眠', '安睡', '深度睡眠', '上床'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'bunny-lilac',
    description: '保持充足温和的夜间睡眠',
  },
  {
    id: 'life.hot_bath',
    label: '泡脚木桶',
    lifeCategory: 'sleep',
    keywords: ['泡脚', '泡澡', '热水澡', '驱寒', '睡前放松'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'bear-yellow',
    description: '睡前热水泡脚或温水沐浴放松',
  },
  {
    id: 'life.no_screen',
    label: '静音沙漏',
    lifeCategory: 'sleep',
    keywords: ['戒手机', '少刷手机', '断网', '护眼', '远离屏幕', '电子排毒'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'moon-blue',
    description: '减少无效刷屏，给眼睛和大脑留白',
  },

  // 5. 艺术创作 (creative: 2 P0 + 4 P1)
  {
    id: 'life.paintbrush',
    label: '画笔与颜料',
    lifeCategory: 'creative',
    keywords: ['画画', '绘画', '速写', '水彩', '手绘', '涂鸦', '插画', 'draw', 'paint'],
    selectable: true,
    priority: 'p0',
    fallbackIconId: 'flower-pink',
    linkedGrowthId: 'growth.generic',
    description: '每日速写、彩铅水彩或插画练习',
    promptSubject: 'a wooden watercolor paintbrush resting on a small ceramic palette with warm pastel paint dots',
  },
  {
    id: 'life.guitar_note',
    label: '暖木吉他',
    lifeCategory: 'creative',
    keywords: ['吉他', '练琴', '钢琴', '音乐', '乐器', '唱歌', '弹琴', 'music', 'guitar'],
    selectable: true,
    priority: 'p0',
    fallbackIconId: 'bear-yellow',
    linkedGrowthId: 'growth.generic',
    description: '乐器练习、练声或音乐创作',
    promptSubject: 'a charming warm-honey acoustic guitar tilted gently with soft rounded silhouette',
  },
  {
    id: 'life.camera_film',
    label: '胶片相机',
    lifeCategory: 'creative',
    keywords: ['摄影', '拍照', '相机', '扫街', '记录光影', 'photo'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'flower-blue',
    description: '用镜头捕捉日常光线与生活片段',
  },
  {
    id: 'life.fountain_pen',
    label: '写作羽笔',
    lifeCategory: 'creative',
    keywords: ['写作', '创作', '写文章', '博客', '故事', '输出'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'flower-purple',
    linkedGrowthId: 'habit.reading',
    description: '持续文字输出、故事创作或随笔写作',
  },
  {
    id: 'life.knitting_yarn',
    label: '毛线团与棒针',
    lifeCategory: 'creative',
    keywords: ['手工', '编织', '钩针', '手作', '刺绣', '拼豆'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'flower-pink',
    description: '手工编织、刺绣等指尖慢创作',
  },
  {
    id: 'life.vinyl_record',
    label: '黑胶唱片',
    lifeCategory: 'creative',
    keywords: ['听歌', '看展', '电影', '审美', '艺术', '欣赏'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'flower-purple',
    description: '认真听一张专辑或定期艺术审美输入',
  },

  // 6. 工作专注 (work: 2 P0 + 4 P1)
  {
    id: 'life.tomato_timer',
    label: '番茄计时器',
    lifeCategory: 'work',
    keywords: ['番茄钟', '专注', '深度工作', '计时', '高效', 'focus', 'pomodoro'],
    selectable: true,
    priority: 'p0',
    fallbackIconId: 'flower-orange',
    linkedGrowthId: 'growth.generic',
    description: '番茄专注时段与免打扰深度工作',
    promptSubject: 'a cute rounded terracotta-red tomato kitchen timer with small sage green leaf crown, no numbers',
  },
  {
    id: 'life.laptop_desk',
    label: '笔记本电脑',
    lifeCategory: 'work',
    keywords: ['工作', '编程', '写代码', '项目', '开发', '副业', '办公', 'code', 'work'],
    selectable: true,
    priority: 'p0',
    fallbackIconId: 'flower-blue',
    linkedGrowthId: 'growth.generic',
    description: '推进核心项目、编程或独立创作',
    promptSubject: 'a clean pastel-cream open laptop computer with soft warm screen glow and minimal rounded form',
  },
  {
    id: 'life.checklist_board',
    label: '清单夹板',
    lifeCategory: 'work',
    keywords: ['计划', '待办', 'todo', '列出清单', '日程', '规划'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'star-gold',
    description: '每天列清三件最重要的事',
  },
  {
    id: 'life.inbox_clean',
    label: '清爽收件箱',
    lifeCategory: 'work',
    keywords: ['邮件', '消息', '清空收件箱', '回复', '整理文件'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'flower-blue',
    description: '定期清理邮件、桌面文件与待回复消息',
  },
  {
    id: 'life.briefcase',
    label: '通勤帆布包',
    lifeCategory: 'work',
    keywords: ['通勤', '上班', '职场', '技能', '职业成长'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'bear-yellow',
    description: '职场复盘或通勤时段微成长',
  },
  {
    id: 'life.calendar_page',
    label: '日历撕页',
    lifeCategory: 'work',
    keywords: ['周计划', '月复盘', '排期', '里程碑', '回顾'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'flower-orange',
    description: '每周/每月固定节奏回顾与排期',
  },

  // 7. 生活秩序 (order: 2 P0 + 4 P1)
  {
    id: 'life.broom_tidy',
    label: '原木小扫帚',
    lifeCategory: 'order',
    keywords: ['整理', '打扫', '家务', '收纳', '断舍离', '清洁', '房间', 'tidy', 'clean'],
    selectable: true,
    priority: 'p0',
    fallbackIconId: 'bear-yellow',
    linkedGrowthId: 'growth.generic',
    description: '每天 10 分钟随手整理房间与家务秩序',
    promptSubject: 'a warm wooden handheld broom with straw bristles tied by a soft sage cotton band',
  },
  {
    id: 'life.toothbrush',
    label: '牙刷与漱口杯',
    lifeCategory: 'order',
    keywords: ['刷牙', '牙线', '护肤', '洗脸', '防晒', '护手霜', '洗漱', 'skincare'],
    selectable: true,
    priority: 'p0',
    fallbackIconId: 'flower-blue',
    linkedGrowthId: 'growth.generic',
    description: '认真刷牙、用牙线与早晚护肤',
    promptSubject: 'a pastel ceramic cup holding a wooden toothbrush with soft sky-blue bristles and small bubbles',
  },
  {
    id: 'life.laundry_basket',
    label: '藤编洗衣篮',
    lifeCategory: 'order',
    keywords: ['洗衣服', '晾衣服', '叠衣服', '衣物整理'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'bear-yellow',
    description: '衣物洗晒与换季收纳',
  },
  {
    id: 'life.desk_tray',
    label: '桌面托盘',
    lifeCategory: 'order',
    keywords: ['整理书桌', '归位', '桌面', '清爽'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'flower-orange',
    description: '睡前清空桌面并把物品放回原位',
  },
  {
    id: 'life.bed_sheet',
    label: '整洁床铺',
    lifeCategory: 'order',
    keywords: ['叠被子', '整理床铺', '换床单', '卧室'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'bunny-lilac',
    description: '早晨顺手铺平床铺，开启清晰一天',
  },
  {
    id: 'life.cooking_pot',
    label: '砂锅小灶',
    lifeCategory: 'order',
    keywords: ['做饭', '下厨', '备餐', '洗碗', '厨房', 'cook'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'flower-orange',
    description: '自己下厨做一顿热饭或睡前清空水槽',
  },

  // 8. 内在情绪 (mind: 2 P0 + 4 P1)
  {
    id: 'life.meditation_leaf',
    label: '静心莲叶',
    lifeCategory: 'mind',
    keywords: ['冥想', '正念', '深呼吸', '呼吸', '放空', '安静', '静坐', 'meditation'],
    selectable: true,
    priority: 'p0',
    fallbackIconId: 'flower-purple',
    linkedGrowthId: 'growth.generic',
    description: '每日静心冥想与正念呼吸练习',
    promptSubject: 'a serene soft-green lotus leaf floating with a tiny dewdrops and gentle warm lotus petal',
  },
  {
    id: 'life.journal_heart',
    label: '情绪日记本',
    lifeCategory: 'mind',
    keywords: ['感恩', '心情', '情绪', '觉察', '写日记', '三件好事', '情绪日记'],
    selectable: true,
    priority: 'p0',
    fallbackIconId: 'flower-pink',
    linkedGrowthId: 'habit.reading',
    description: '记录每天的感恩小事与真实心情',
    promptSubject: 'a warm blush-pink cloth journal with a small stitched heart emblem on the cover',
  },
  {
    id: 'life.incense_candle',
    label: '香薰蜡烛',
    lifeCategory: 'mind',
    keywords: ['放松', '减压', '香薰', '点蜡烛', '独处', '疗愈'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'star-gold',
    description: '给自己一段不被打扰的柔和独处时刻',
  },
  {
    id: 'life.sun_window',
    label: '窗边阳光',
    lifeCategory: 'mind',
    keywords: ['晒太阳', '透气', '看看窗外', '采光', '好心情'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'star-gold',
    description: '白天晒十分钟太阳，照拂身心节律',
  },
  {
    id: 'life.cloud_breath',
    label: '轻云呼气',
    lifeCategory: 'mind',
    keywords: ['焦虑', '暂停', '深呼吸', '情绪稳定', '不生气'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'flower-blue',
    description: '情绪紧绷时做三次缓慢深呼吸',
  },
  {
    id: 'life.mirror_smile',
    label: '温柔小镜子',
    lifeCategory: 'mind',
    keywords: ['夸夸自己', '自我肯定', '微笑', '接纳', '自信'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'flower-pink',
    description: '睡前肯定今天认真生活的自己',
  },

  // 9. 关系陪伴 (social: 2 P0 + 4 P1)
  {
    id: 'life.letter_envelope',
    label: '暖心信封',
    lifeCategory: 'social',
    keywords: ['联系', '家人', '朋友', '问候', '发消息', '聊天', '社交', '感谢'],
    selectable: true,
    priority: 'p0',
    fallbackIconId: 'flower-pink',
    linkedGrowthId: 'growth.generic',
    description: '主动问候关心的人或回一封认真消息',
    promptSubject: 'a warm cream paper envelope sealed with a tiny terracotta-pink wax heart seal',
  },
  {
    id: 'life.paw_pet',
    label: '小猫爪印',
    lifeCategory: 'social',
    keywords: ['猫', '狗', '宠物', '遛狗', '铲屎', '喂猫', '梳毛', 'pet'],
    selectable: true,
    priority: 'p0',
    fallbackIconId: 'bear-yellow',
    linkedGrowthId: 'growth.generic',
    description: '照料毛孩子、遛狗或陪宠物玩耍',
    promptSubject: 'a warm oat-beige cute cat paw cushion illustration with soft blush-pink pads',
  },
  {
    id: 'life.two_mugs',
    label: '双人茶杯',
    lifeCategory: 'social',
    keywords: ['伴侣', '约会', '家庭', '聚会', '一起吃饭', '陪伴'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'flower-orange',
    description: '留出高质量的陪伴与共处时光',
  },
  {
    id: 'life.gift_parcel',
    label: '心愿小礼盒',
    lifeCategory: 'social',
    keywords: ['送礼', '惊喜', '仪式感', '表达感谢', '礼物', 'gift'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'flower-purple',
    description: '准备小礼物或制造温暖生活仪式感',
  },
  {
    id: 'life.phone_call',
    label: '听筒暖线',
    lifeCategory: 'social',
    keywords: ['打电话', '父母', '爸妈', '视频', '语音'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'flower-blue',
    description: '定期给父母或远方好友通个电话',
  },
  {
    id: 'life.baby_rattle',
    label: '亲子绘本',
    lifeCategory: 'social',
    keywords: ['孩子', '宝宝', '亲子', '共读', '讲故事'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'bunny-lilac',
    description: '亲子共读与温柔陪伴成长',
  },

  // 10. 财务消费 (finance: 2 P0 + 4 P1)
  {
    id: 'life.piggy_jar',
    label: '零钱存钱罐',
    lifeCategory: 'finance',
    keywords: ['存钱', '攒钱', '储蓄', '理财', '存一笔', '省钱', 'save'],
    selectable: true,
    priority: 'p0',
    fallbackIconId: 'star-gold',
    linkedGrowthId: 'growth.generic',
    description: '定期储蓄、攒小金库与理性积累',
    promptSubject: 'a clear glass mason savings jar filled partway with warm honey-gold coins and a tiny leaf',
  },
  {
    id: 'life.receipt_book',
    label: '记账票据本',
    lifeCategory: 'finance',
    keywords: ['记账', '开销', '预算', '账单', '复盘消费', '财务', 'expense'],
    selectable: true,
    priority: 'p0',
    fallbackIconId: 'flower-orange',
    linkedGrowthId: 'growth.generic',
    description: '每日随手记账与定期预算复盘',
    promptSubject: 'a cozy folded paper receipt slip tucked into a small sage-green pocket ledger without numbers',
  },
  {
    id: 'life.no_spend_tag',
    label: '冷静标签',
    lifeCategory: 'finance',
    keywords: ['零消费', '不花钱', '少买', '理性购物', '克制消费'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'flower-blue',
    description: '零消费日或购物前冷静 24 小时',
  },
  {
    id: 'life.coin_sprout',
    label: '金币嫩芽',
    lifeCategory: 'finance',
    keywords: ['定投', '复利', '投资', '财商', '理财学习'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'star-gold',
    linkedGrowthId: 'growth.generic',
    description: '长期定投与稳健财务习惯',
  },
  {
    id: 'life.wallet_linen',
    label: '亚麻钱包',
    lifeCategory: 'finance',
    keywords: ['对账', '整理账单', '钱包', '信用卡'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'bear-yellow',
    description: '每周对账与清理多余订阅',
  },
  {
    id: 'life.lunch_box',
    label: '自带便当盒',
    lifeCategory: 'finance',
    keywords: ['带饭', '便当', '少点外卖', '不点外卖', '午饭'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'flower-orange',
    description: '自己带便当，健康又省钱',
  },

  // 11. 自然成长 (nature: 1 P0 + 5 P1) -> exact 24 P0 total!
  {
    id: 'life.potted_plant',
    label: '窗台盆栽',
    lifeCategory: 'nature',
    keywords: ['植物', '浇花', '阳台', '盆栽', '迷迭香', '绿植', '养花', 'plant'],
    selectable: true,
    priority: 'p0',
    fallbackIconId: 'flower-orange',
    linkedGrowthId: 'growth.generic',
    description: '给植物浇水松土、照顾窗台绿意',
    promptSubject: 'a small warm terracotta flowerpot with lush rounded sage-green rosemary and tender leaves',
  },
  {
    id: 'life.sprout_seed',
    label: '破土新芽',
    lifeCategory: 'nature',
    keywords: ['成长', '坚持', '微习惯', '种子', '发芽', '新手'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'flower-orange',
    linkedGrowthId: 'growth.generic',
    description: '象征一切温柔起步的通用成长物件',
  },
  {
    id: 'life.watering_can',
    label: '小洒水壶',
    lifeCategory: 'nature',
    keywords: ['园艺', '浇水', '种花', '花草'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'flower-blue',
    linkedGrowthId: 'growth.generic',
    description: '阳台园艺与花草照料',
  },
  {
    id: 'life.autumn_leaf',
    label: '树叶标本',
    lifeCategory: 'nature',
    keywords: ['公园', '观察自然', '散心', '树叶', '自然笔记'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'flower-orange',
    description: '公园 20 分钟与自然树叶观察',
  },
  {
    id: 'life.sunrise_hill',
    label: '清晨远山',
    lifeCategory: 'nature',
    keywords: ['徒步', '爬山', '看日出', '户外', '郊游'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'star-gold',
    description: '周末轻徒步与亲近山野',
  },
  {
    id: 'life.rainbow_rain',
    label: '晴雨云朵',
    lifeCategory: 'nature',
    keywords: ['天气', '看天空', '晚霞', '四季', '云朵'],
    selectable: true,
    priority: 'p1',
    fallbackIconId: 'flower-blue',
    description: '抬头看看天空、云朵与傍晚霞光',
  },

  // 12. 自由装饰 (decor: 8 built-in official icons preserving 100% of legacy HabitIconId!)
  {
    id: 'decor.flower_pink',
    label: '粉花',
    lifeCategory: 'decor',
    keywords: ['粉花', '花朵', '装饰', '默认', 'flower', 'pink'],
    selectable: true,
    priority: 'builtin',
    fallbackIconId: 'flower-pink',
    legacyIconId: 'flower-pink',
    description: '经典自由装饰 · 暖粉小花（内置正式图标）',
  },
  {
    id: 'decor.bear_yellow',
    label: '小熊',
    lifeCategory: 'decor',
    keywords: ['小熊', '熊', '可爱', '装饰', 'bear'],
    selectable: true,
    priority: 'builtin',
    fallbackIconId: 'bear-yellow',
    legacyIconId: 'bear-yellow',
    description: '经典自由装饰 · 暖黄小熊（兼容旧 flower-yellow）',
  },
  {
    id: 'decor.flower_blue',
    label: '蓝花',
    lifeCategory: 'decor',
    keywords: ['蓝花', '花朵', '清爽', '装饰', 'blue'],
    selectable: true,
    priority: 'builtin',
    fallbackIconId: 'flower-blue',
    legacyIconId: 'flower-blue',
    description: '经典自由装饰 · 晴蓝小花（内置正式图标）',
  },
  {
    id: 'decor.flower_purple',
    label: '紫花',
    lifeCategory: 'decor',
    keywords: ['紫花', '花朵', '柔和', '装饰', 'purple'],
    selectable: true,
    priority: 'builtin',
    fallbackIconId: 'flower-purple',
    legacyIconId: 'flower-purple',
    description: '经典自由装饰 · 丁香紫花（内置正式图标）',
  },
  {
    id: 'decor.flower_orange',
    label: '橙花',
    lifeCategory: 'decor',
    keywords: ['橙花', '花朵', '阳光', '装饰', 'orange'],
    selectable: true,
    priority: 'builtin',
    fallbackIconId: 'flower-orange',
    legacyIconId: 'flower-orange',
    description: '经典自由装饰 · 暖橙小花（内置正式图标）',
  },
  {
    id: 'decor.star_gold',
    label: '星星',
    lifeCategory: 'decor',
    keywords: ['星星', '星标', '高亮', '装饰', 'star'],
    selectable: true,
    priority: 'builtin',
    fallbackIconId: 'star-gold',
    legacyIconId: 'star-gold',
    description: '经典自由装饰 · 暖金星星（内置正式图标）',
  },
  {
    id: 'decor.moon_blue',
    label: '月亮',
    lifeCategory: 'decor',
    keywords: ['月亮', '晚安', '夜色', '装饰', 'moon'],
    selectable: true,
    priority: 'builtin',
    fallbackIconId: 'moon-blue',
    legacyIconId: 'moon-blue',
    description: '经典自由装饰 · 雾蓝弯月（内置正式图标）',
  },
  {
    id: 'decor.bunny_lilac',
    label: '小兔',
    lifeCategory: 'decor',
    keywords: ['小兔', '兔子', '温柔', '装饰', 'bunny'],
    selectable: true,
    priority: 'builtin',
    fallbackIconId: 'bunny-lilac',
    legacyIconId: 'bunny-lilac',
    description: '经典自由装饰 · 丁香小兔（内置正式图标）',
  },
] as const

/**
 * AA2-006: Legacy HabitIconId -> Stable Semantic ID compatibility map.
 * Preserves 100% of historical habits including the older 'flower-yellow' alias.
 */
export const LEGACY_HABIT_ICON_TO_SEMANTIC_ID: Readonly<Record<string, string>> = {
  'flower-pink': 'decor.flower_pink',
  'bear-yellow': 'decor.bear_yellow',
  'flower-yellow': 'decor.bear_yellow',
  'flower-blue': 'decor.flower_blue',
  'flower-purple': 'decor.flower_purple',
  'flower-orange': 'decor.flower_orange',
  'star-gold': 'decor.star_gold',
  'moon-blue': 'decor.moon_blue',
  'bunny-lilac': 'decor.bunny_lilac',
}

export function normalizeHabitIconSemanticId(iconId?: string): string {
  if (!iconId) return 'decor.flower_pink'
  const mapped = LEGACY_HABIT_ICON_TO_SEMANTIC_ID[iconId]
  if (mapped) return mapped
  if (LIFE_SEMANTIC_CATALOG.some((item) => item.id === iconId)) {
    return iconId
  }
  return 'decor.flower_pink'
}

export function getLifeSemanticAsset(
  idOrLegacy: string,
): LifeSemanticAssetDefinition | undefined {
  const normalized = normalizeHabitIconSemanticId(idOrLegacy)
  return LIFE_SEMANTIC_CATALOG.find((item) => item.id === normalized)
}

/**
 * AA2-004: Pure local keyword recommendation from habit name (zero network calls).
 */
export function recommendLifeAssetsByHabitName(
  habitName: string,
  limit = 6,
): LifeSemanticAssetDefinition[] {
  const normalized = habitName.trim().toLowerCase()
  if (!normalized) return []

  const scored: Array<{ item: LifeSemanticAssetDefinition; score: number }> = []
  for (const item of LIFE_SEMANTIC_CATALOG) {
    if (!item.selectable || item.lifeCategory === 'decor') continue
    let score = 0
    if (normalized.includes(item.label.toLowerCase())) {
      score += 12
    }
    for (const kw of item.keywords) {
      const k = kw.toLowerCase()
      if (normalized === k) {
        score += 15
      } else if (normalized.includes(k)) {
        score += 6 + Math.min(k.length, 4)
      } else if (k.includes(normalized) && normalized.length >= 2) {
        score += 4
      }
    }
    if (score > 0) {
      if (item.priority === 'p0') score += 1
      scored.push({ item, score })
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.item)
}

/**
 * AA2-004: Search life semantics by keyword & optional category.
 */
export function searchLifeAssets({
  query = '',
  category = 'all',
}: {
  query?: string
  category?: 'all' | LifeSemanticCategoryId
} = {}): LifeSemanticAssetDefinition[] {
  const q = query.trim().toLowerCase()
  return LIFE_SEMANTIC_CATALOG.filter((item) => {
    if (category !== 'all' && item.lifeCategory !== category) return false
    if (!q) return true
    return (
      item.label.toLowerCase().includes(q) ||
      item.id.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.keywords.some((kw) => kw.toLowerCase().includes(q))
    )
  })
}

/**
 * Determine formal delivery status of a life semantic inside a given pack:
 * - 'official': pack explicitly supplies a non-placeholder entry, OR it's a built-in decor icon
 * - 'placeholder': pack supplies an entry marked placeholder: true
 * - 'missing': pack has no asset entry for this semantic ID
 */
export function getLifeAssetDeliveryStatus(
  item: LifeSemanticAssetDefinition,
  pack: ArtPackManifest | null,
): AssetDeliveryStatus {
  const entry = pack?.assets?.[item.id]
  if (entry && entry.kind === 'static' && entry.src) {
    return entry.placeholder ? 'placeholder' : 'official'
  }
  if (item.priority === 'builtin' && item.legacyIconId) {
    return 'official'
  }
  return 'missing'
}

/**
 * AA2-002 / AA2-003: Compute coverage & production gap checklist for a pack across all 74 life semantics.
 */
export function auditLifeCatalogCoverage(
  pack: ArtPackManifest | null,
): LifeCatalogCoverageReport {
  let officialCount = 0
  let placeholderCount = 0
  let missingCount = 0
  let p0Total = 0
  let p0Official = 0
  let p0Placeholder = 0
  let p0Missing = 0

  const byCategoryMap = new Map<
    LifeSemanticCategoryId,
    { label: string; total: number; official: number; placeholder: number; missing: number }
  >()
  for (const cat of LIFE_SEMANTIC_CATEGORIES) {
    byCategoryMap.set(cat.id, {
      label: cat.label,
      total: 0,
      official: 0,
      placeholder: 0,
      missing: 0,
    })
  }

  const productionGaps: LifeCatalogCoverageReport['productionGaps'] = []

  for (const item of LIFE_SEMANTIC_CATALOG) {
    const status = getLifeAssetDeliveryStatus(item, pack)
    const bucket = byCategoryMap.get(item.lifeCategory)!
    bucket.total += 1
    if (status === 'official') {
      officialCount += 1
      bucket.official += 1
    } else if (status === 'placeholder') {
      placeholderCount += 1
      bucket.placeholder += 1
    } else {
      missingCount += 1
      bucket.missing += 1
    }

    if (item.priority === 'p0') {
      p0Total += 1
      if (status === 'official') p0Official += 1
      else if (status === 'placeholder') p0Placeholder += 1
      else p0Missing += 1
    }

    if (status !== 'official') {
      productionGaps.push({
        id: item.id,
        label: item.label,
        lifeCategory: item.lifeCategory,
        priority: item.priority,
        status,
        promptSubject: item.promptSubject,
      })
    }
  }

  return {
    packId: pack?.packId ?? 'none',
    packName: pack?.name ?? '无素材包',
    totalSelectable: LIFE_SEMANTIC_CATALOG.length,
    officialCount,
    placeholderCount,
    missingCount,
    p0Total,
    p0Official,
    p0Placeholder,
    p0Missing,
    byCategory: LIFE_SEMANTIC_CATEGORIES.map((cat) => ({
      categoryId: cat.id,
      ...byCategoryMap.get(cat.id)!,
    })),
    productionGaps,
  }
}

export function getFallbackIconForLifeSemantic(idOrLegacy: string): HabitIconId {
  return getLifeSemanticAsset(idOrLegacy)?.fallbackIconId ?? 'flower-pink'
}
