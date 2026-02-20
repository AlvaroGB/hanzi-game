import React, { useState, useEffect, useCallback, useRef } from 'react';
import HSK_VOCABULARY from './hsk-vocabulary.json';
import EXAMPLE_SENTENCES from './example-sentences.json';
import { auth, signInWithGoogle, signOutUser, onAuthChange, saveToCloud, loadFromCloud, deleteCloudSave, deleteUserData, submitFeedback } from './firebase';
// Music assets — imported as Vite assets so they are bundled into dist/assets/
// and cannot be lost from the working tree. Vite returns hashed URLs at build time.
import musicMenuStudy from './assets/music/menu-study.mp3';
import musicGameplay from './assets/music/gameplay.mp3';
import musicGameover from './assets/music/gameover.mp3';

// ============================================================
// VOCABULARY DATA (HSK 1-3, loaded from generated JSON)
// ============================================================
const ALL_VOCAB = HSK_VOCABULARY;
// Lookup map: hanzi → array of IDs (for save migration of split entries)
const HANZI_TO_IDS = {};
ALL_VOCAB.forEach(v => { if (!HANZI_TO_IDS[v.hanzi]) HANZI_TO_IDS[v.hanzi] = []; HANZI_TO_IDS[v.hanzi].push(v.id); });
// Multi-meaning lookup: which hanzi have split entries (e.g., 分 = minute/part)
const MULTI_MEANING = new Set();
for (const [hanzi, ids] of Object.entries(HANZI_TO_IDS)) { if (ids.length > 1) MULTI_MEANING.add(hanzi); }
const VOCAB_BY_ID = {};
ALL_VOCAB.forEach(v => { VOCAB_BY_ID[v.id] = v; });

// Character breakdown for multi-character words — helps recall compound meanings
const WORD_BREAKDOWN = {
  '中学生': [{ char: '中', meaning: 'middle' }, { char: '学', meaning: 'study' }, { char: '生', meaning: 'life' }],
  '半年': [{ char: '半', meaning: 'half' }, { char: '年', meaning: 'year' }],
  '看病': [{ char: '看', meaning: 'see' }, { char: '病', meaning: 'sick' }],
  '请坐': [{ char: '请', meaning: 'please' }, { char: '坐', meaning: 'sit' }],
  '记得': [{ char: '记', meaning: 'remember' }, { char: '得', meaning: 'get' }],
  '上班': [{ char: '上', meaning: 'on' }, { char: '班', meaning: 'class' }],
  '这儿': [{ char: '这', meaning: 'this' }, { char: '儿', meaning: '(suffix)' }],
  '起床': [{ char: '起', meaning: 'rise' }, { char: '床', meaning: 'bed' }],
  '一点儿': [{ char: '一', meaning: 'one' }, { char: '点', meaning: 'point' }, { char: '儿', meaning: '(suffix)' }],
  '那里': [{ char: '那', meaning: 'that' }, { char: '里', meaning: 'inside' }],
  '听到': [{ char: '听', meaning: 'listen' }, { char: '到', meaning: 'reach' }],
  '回去': [{ char: '回', meaning: 'return' }, { char: '去', meaning: 'go' }],
  '哪里': [{ char: '哪', meaning: 'which' }, { char: '里', meaning: 'inside' }],
  '西边': [{ char: '西', meaning: 'west' }, { char: '边', meaning: 'side' }],
  '东边': [{ char: '东', meaning: 'east' }, { char: '边', meaning: 'side' }],
  '哪些': [{ char: '哪', meaning: 'which' }, { char: '些', meaning: 'some' }],
  '路上': [{ char: '路', meaning: 'road' }, { char: '上', meaning: 'on' }],
  '北边': [{ char: '北', meaning: 'north' }, { char: '边', meaning: 'side' }],
  '车上': [{ char: '车', meaning: 'vehicle' }, { char: '上', meaning: 'on' }],
  '你们': [{ char: '你', meaning: 'you' }, { char: '们', meaning: '(plural)' }],
  '下边': [{ char: '下', meaning: 'off' }, { char: '边', meaning: 'side' }],
  '一起': [{ char: '一', meaning: 'one' }, { char: '起', meaning: 'rise' }],
  '帮忙': [{ char: '帮', meaning: 'help' }, { char: '忙', meaning: 'busy' }],
  '下班': [{ char: '下', meaning: 'off' }, { char: '班', meaning: 'class' }],
  '一边': [{ char: '一', meaning: 'one' }, { char: '边', meaning: 'side' }],
  '星期日': [{ char: '星', meaning: 'star' }, { char: '期', meaning: 'period' }, { char: '日', meaning: 'day' }],
  '常常': [{ char: '常', meaning: 'often' }, { char: '常', meaning: 'often' }],
  '电视': [{ char: '电', meaning: 'electric' }, { char: '视', meaning: 'view' }],
  '女孩儿': [{ char: '女', meaning: 'female' }, { char: '孩', meaning: 'child' }, { char: '儿', meaning: '(suffix)' }],
  '忘记': [{ char: '忘', meaning: 'forget' }, { char: '记', meaning: 'remember' }],
  '左边': [{ char: '左', meaning: 'left' }, { char: '边', meaning: 'side' }],
  '前边': [{ char: '前', meaning: 'front' }, { char: '边', meaning: 'side' }],
  '有些': [{ char: '有', meaning: 'have' }, { char: '些', meaning: 'some' }],
  '杯子': [{ char: '杯', meaning: 'cup' }, { char: '子', meaning: 'child' }],
  '真的': [{ char: '真', meaning: 'true' }, { char: '的', meaning: '(possessive)' }],
  '家里': [{ char: '家', meaning: 'home' }, { char: '里', meaning: 'inside' }],
  '新年': [{ char: '新', meaning: 'new' }, { char: '年', meaning: 'year' }],
  '时间': [{ char: '时', meaning: 'time' }, { char: '间', meaning: 'between' }],
  '国家': [{ char: '国', meaning: 'country' }, { char: '家', meaning: 'home' }],
  '外国': [{ char: '外', meaning: 'outside' }, { char: '国', meaning: 'country' }],
  '坐下': [{ char: '坐', meaning: 'sit' }, { char: '下', meaning: 'off' }],
  '没什么': [{ char: '没', meaning: 'not' }, { char: '什', meaning: 'what' }, { char: '么', meaning: '(particle)' }],
  '睡觉': [{ char: '睡', meaning: 'sleep' }, { char: '觉', meaning: 'feel' }],
  '汉字': [{ char: '汉', meaning: 'Chinese' }, { char: '字', meaning: 'character' }],
  '南边': [{ char: '南', meaning: 'south' }, { char: '边', meaning: 'side' }],
  '唱歌': [{ char: '唱', meaning: 'sing' }, { char: '歌', meaning: 'song' }],
  '男孩儿': [{ char: '男', meaning: 'male' }, { char: '孩', meaning: 'child' }, { char: '儿', meaning: '(suffix)' }],
  '小朋友': [{ char: '小', meaning: 'small' }, { char: '朋', meaning: 'friend' }, { char: '友', meaning: 'friend' }],
  '右边': [{ char: '右', meaning: 'right' }, { char: '边', meaning: 'side' }],
  '下次': [{ char: '下', meaning: 'off' }, { char: '次', meaning: 'time (occurrence)' }],
  '关上': [{ char: '关', meaning: 'close' }, { char: '上', meaning: 'on' }],
  '吃饭': [{ char: '吃', meaning: 'eat' }, { char: '饭', meaning: 'meal' }],
  '网友': [{ char: '网', meaning: 'network' }, { char: '友', meaning: 'friend' }],
  '回到': [{ char: '回', meaning: 'return' }, { char: '到', meaning: 'reach' }],
  '走路': [{ char: '走', meaning: 'walk' }, { char: '路', meaning: 'road' }],
  '外边': [{ char: '外', meaning: 'outside' }, { char: '边', meaning: 'side' }],
  '这边': [{ char: '这', meaning: 'this' }, { char: '边', meaning: 'side' }],
  '好看': [{ char: '好', meaning: 'good' }, { char: '看', meaning: 'see' }],
  '老人': [{ char: '老', meaning: 'old' }, { char: '人', meaning: 'person' }],
  '别的': [{ char: '别', meaning: 'don\'t' }, { char: '的', meaning: '(possessive)' }],
  '还有': [{ char: '还', meaning: 'still' }, { char: '有', meaning: 'have' }],
  '身体': [{ char: '身', meaning: 'body' }, { char: '体', meaning: 'body' }],
  '来到': [{ char: '来', meaning: 'come' }, { char: '到', meaning: 'reach' }],
  '日期': [{ char: '日', meaning: 'day' }, { char: '期', meaning: 'period' }],
  '女人': [{ char: '女', meaning: 'female' }, { char: '人', meaning: 'person' }],
  '大学': [{ char: '大', meaning: 'big' }, { char: '学', meaning: 'study' }],
  '没关系': [{ char: '没', meaning: 'not' }, { char: '关', meaning: 'close' }, { char: '系', meaning: 'department' }],
  '男人': [{ char: '男', meaning: 'male' }, { char: '人', meaning: 'person' }],
  '不用': [{ char: '不', meaning: 'not' }, { char: '用', meaning: 'use' }],
  '名字': [{ char: '名', meaning: 'name' }, { char: '字', meaning: 'character' }],
  '本子': [{ char: '本', meaning: 'measure word (book' }, { char: '子', meaning: 'child' }],
  '爷爷': [{ char: '爷', meaning: 'grandpa' }, { char: '爷', meaning: 'grandpa' }],
  '在家': [{ char: '在', meaning: 'at' }, { char: '家', meaning: 'home' }],
  '学生': [{ char: '学', meaning: 'study' }, { char: '生', meaning: 'life' }],
  '儿子': [{ char: '儿', meaning: '(suffix)' }, { char: '子', meaning: 'child' }],
  '学校': [{ char: '学', meaning: 'study' }, { char: '校', meaning: 'school' }],
  '机场': [{ char: '机', meaning: 'machine' }, { char: '场', meaning: 'field' }],
  '学院': [{ char: '学', meaning: 'study' }, { char: '院', meaning: 'courtyard' }],
  '机票': [{ char: '机', meaning: 'machine' }, { char: '票', meaning: 'ticket' }],
  '休息': [{ char: '休', meaning: 'rest' }, { char: '息', meaning: 'breath' }],
  '说话': [{ char: '说', meaning: 'speak' }, { char: '话', meaning: 'speech' }],
  '玩儿': [{ char: '玩', meaning: 'play' }, { char: '儿', meaning: '(suffix)' }],
  '东西': [{ char: '东', meaning: 'east' }, { char: '西', meaning: 'west' }],
  '路口': [{ char: '路', meaning: 'road' }, { char: '口', meaning: 'mouth' }],
  '这些': [{ char: '这', meaning: 'this' }, { char: '些', meaning: 'some' }],
  '饭店': [{ char: '饭', meaning: 'meal' }, { char: '店', meaning: 'shop' }],
  '孩子': [{ char: '孩', meaning: 'child' }, { char: '子', meaning: 'child' }],
  '弟弟': [{ char: '弟', meaning: 'younger brother' }, { char: '弟', meaning: 'younger brother' }],
  '好听': [{ char: '好', meaning: 'good' }, { char: '听', meaning: 'listen' }],
  '好玩儿': [{ char: '好', meaning: 'good' }, { char: '玩', meaning: 'play' }, { char: '儿', meaning: '(suffix)' }],
  '北京': [{ char: '北', meaning: 'north' }, { char: '京', meaning: 'capital' }],
  '好吃': [{ char: '好', meaning: 'good' }, { char: '吃', meaning: 'eat' }],
  '车站': [{ char: '车', meaning: 'vehicle' }, { char: '站', meaning: 'stand' }],
  '后天': [{ char: '后', meaning: 'after' }, { char: '天', meaning: 'sky' }],
  '车票': [{ char: '车', meaning: 'vehicle' }, { char: '票', meaning: 'ticket' }],
  '后边': [{ char: '后', meaning: 'after' }, { char: '边', meaning: 'side' }],
  '下课': [{ char: '下', meaning: 'off' }, { char: '课', meaning: 'lesson' }],
  '得到': [{ char: '得', meaning: 'get' }, { char: '到', meaning: 'reach' }],
  '一半': [{ char: '一', meaning: 'one' }, { char: '半', meaning: 'half' }],
  '下雨': [{ char: '下', meaning: 'off' }, { char: '雨', meaning: 'rain' }],
  '一样': [{ char: '一', meaning: 'one' }, { char: '样', meaning: 'kind' }],
  '下午': [{ char: '下', meaning: 'off' }, { char: '午', meaning: 'noon' }],
  '一些': [{ char: '一', meaning: 'one' }, { char: '些', meaning: 'some' }],
  '课本': [{ char: '课', meaning: 'lesson' }, { char: '本', meaning: 'measure word (book' }],
  '打球': [{ char: '打', meaning: 'do' }, { char: '球', meaning: 'ball' }],
  '打电话': [{ char: '打', meaning: 'do' }, { char: '电', meaning: 'electric' }, { char: '话', meaning: 'speech' }],
  '课文': [{ char: '课', meaning: 'lesson' }, { char: '文', meaning: 'writing' }],
  '打开': [{ char: '打', meaning: 'do' }, { char: '开', meaning: 'open' }],
  '哥哥': [{ char: '哥', meaning: 'older brother' }, { char: '哥', meaning: 'older brother' }],
  '打车': [{ char: '打', meaning: 'do' }, { char: '车', meaning: 'vehicle' }],
  '对不起': [{ char: '对', meaning: 'right' }, { char: '不', meaning: 'not' }, { char: '起', meaning: 'rise' }],
  '生气': [{ char: '生', meaning: 'life' }, { char: '气', meaning: 'air' }],
  '放学': [{ char: '放', meaning: 'put' }, { char: '学', meaning: 'study' }],
  '生病': [{ char: '生', meaning: 'life' }, { char: '病', meaning: 'sick' }],
  '放假': [{ char: '放', meaning: 'put' }, { char: '假', meaning: 'fake' }],
  '生日': [{ char: '生', meaning: 'life' }, { char: '日', meaning: 'day' }],
  '星期': [{ char: '星', meaning: 'star' }, { char: '期', meaning: 'period' }],
  '老师': [{ char: '老', meaning: 'old' }, { char: '师', meaning: 'teacher' }],
  '找到': [{ char: '找', meaning: 'find' }, { char: '到', meaning: 'reach' }],
  '非常': [{ char: '非', meaning: 'not' }, { char: '常', meaning: 'often' }],
  '医院': [{ char: '医', meaning: 'doctor' }, { char: '院', meaning: 'courtyard' }],
  '动作': [{ char: '动', meaning: 'move' }, { char: '作', meaning: 'make' }],
  '医生': [{ char: '医', meaning: 'doctor' }, { char: '生', meaning: 'life' }],
  '教学楼': [{ char: '教', meaning: 'teach' }, { char: '学', meaning: 'study' }, { char: '楼', meaning: 'floor' }],
  '电脑': [{ char: '电', meaning: 'electric' }, { char: '脑', meaning: 'brain' }],
  '电影院': [{ char: '电', meaning: 'electric' }, { char: '影', meaning: 'shadow' }, { char: '院', meaning: 'courtyard' }],
  '是不是': [{ char: '是', meaning: 'be' }, { char: '不', meaning: 'not' }, { char: '是', meaning: 'be' }],
  '电话': [{ char: '电', meaning: 'electric' }, { char: '话', meaning: 'speech' }],
  '中国': [{ char: '中', meaning: 'middle' }, { char: '国', meaning: 'country' }],
  '电影': [{ char: '电', meaning: 'electric' }, { char: '影', meaning: 'shadow' }],
  '中午': [{ char: '中', meaning: 'middle' }, { char: '午', meaning: 'noon' }],
  '中文': [{ char: '中', meaning: 'middle' }, { char: '文', meaning: 'writing' }],
  '读书': [{ char: '读', meaning: 'read' }, { char: '书', meaning: 'book' }],
  '包子': [{ char: '包', meaning: 'bag' }, { char: '子', meaning: 'child' }],
  '还是': [{ char: '还', meaning: 'still' }, { char: '是', meaning: 'be' }],
  '晚饭': [{ char: '晚', meaning: 'late' }, { char: '饭', meaning: 'meal' }],
  '桌子': [{ char: '桌', meaning: 'table' }, { char: '子', meaning: 'child' }],
  '晚上': [{ char: '晚', meaning: 'late' }, { char: '上', meaning: 'on' }],
  '今天': [{ char: '今', meaning: 'today' }, { char: '天', meaning: 'sky' }],
  '今年': [{ char: '今', meaning: 'today' }, { char: '年', meaning: 'year' }],
  '她们': [{ char: '她', meaning: 'she' }, { char: '们', meaning: '(plural)' }],
  '鸡蛋': [{ char: '鸡', meaning: 'chicken' }, { char: '蛋', meaning: 'egg' }],
  '重要': [{ char: '重', meaning: 'heavy' }, { char: '要', meaning: 'want' }],
  '妈妈': [{ char: '妈', meaning: 'mom' }, { char: '妈', meaning: 'mom' }],
  '旁边': [{ char: '旁', meaning: 'beside' }, { char: '边', meaning: 'side' }],
  '洗手间': [{ char: '洗', meaning: 'wash' }, { char: '手', meaning: 'hand' }, { char: '间', meaning: 'between' }],
  '面包': [{ char: '面', meaning: 'face' }, { char: '包', meaning: 'bag' }],
  '面条儿': [{ char: '面', meaning: 'face' }, { char: '条', meaning: 'strip (MW)' }, { char: '儿', meaning: '(suffix)' }],
  '飞机': [{ char: '飞', meaning: 'fly' }, { char: '机', meaning: 'machine' }],
  '觉得': [{ char: '觉', meaning: 'feel' }, { char: '得', meaning: 'get' }],
  '米饭': [{ char: '米', meaning: 'meter' }, { char: '饭', meaning: 'meal' }],
  '出去': [{ char: '出', meaning: 'out' }, { char: '去', meaning: 'go' }],
  '出来': [{ char: '出', meaning: 'out' }, { char: '来', meaning: 'come' }],
  '女儿': [{ char: '女', meaning: 'female' }, { char: '儿', meaning: '(suffix)' }],
  '同学': [{ char: '同', meaning: 'same' }, { char: '学', meaning: 'study' }],
  '女朋友': [{ char: '女', meaning: 'female' }, { char: '朋', meaning: 'friend' }, { char: '友', meaning: 'friend' }],
  '书包': [{ char: '书', meaning: 'book' }, { char: '包', meaning: 'bag' }],
  '书店': [{ char: '书', meaning: 'book' }, { char: '店', meaning: 'shop' }],
  '里边': [{ char: '里', meaning: 'inside' }, { char: '边', meaning: 'side' }],
  '楼上': [{ char: '楼', meaning: 'floor' }, { char: '上', meaning: 'on' }],
  '前天': [{ char: '前', meaning: 'front' }, { char: '天', meaning: 'sky' }],
  '楼下': [{ char: '楼', meaning: 'floor' }, { char: '下', meaning: 'off' }],
  '告诉': [{ char: '告', meaning: 'tell' }, { char: '诉', meaning: 'complain' }],
  '有名': [{ char: '有', meaning: 'have' }, { char: '名', meaning: 'name' }],
  '有时候': [{ char: '有', meaning: 'have' }, { char: '时', meaning: 'time' }, { char: '候', meaning: 'time' }],
  '我们': [{ char: '我', meaning: 'I' }, { char: '们', meaning: '(plural)' }],
  '有用': [{ char: '有', meaning: 'have' }, { char: '用', meaning: 'use' }],
  '家人': [{ char: '家', meaning: 'home' }, { char: '人', meaning: 'person' }],
  '再见': [{ char: '再', meaning: 'again' }, { char: '见', meaning: 'see' }],
  '商店': [{ char: '商', meaning: 'merchant' }, { char: '店', meaning: 'shop' }],
  '商场': [{ char: '商', meaning: 'merchant' }, { char: '场', meaning: 'field' }],
  '认真': [{ char: '认', meaning: 'recognize' }, { char: '真', meaning: 'true' }],
  '认识': [{ char: '认', meaning: 'recognize' }, { char: '识', meaning: 'knowledge' }],
  '爱好': [{ char: '爱', meaning: 'love' }, { char: '好', meaning: 'good' }],
  '进来': [{ char: '进', meaning: 'enter' }, { char: '来', meaning: 'come' }],
  '高兴': [{ char: '高', meaning: 'tall' }, { char: '兴', meaning: 'joy' }],
  '国外': [{ char: '国', meaning: 'country' }, { char: '外', meaning: 'outside' }],
  '进去': [{ char: '进', meaning: 'enter' }, { char: '去', meaning: 'go' }],
  '昨天': [{ char: '昨', meaning: 'yesterday' }, { char: '天', meaning: 'sky' }],
  '妹妹': [{ char: '妹', meaning: 'younger sister' }, { char: '妹', meaning: 'younger sister' }],
  '没有': [{ char: '没', meaning: 'not' }, { char: '有', meaning: 'have' }],
  '手机': [{ char: '手', meaning: 'hand' }, { char: '机', meaning: 'machine' }],
  '开会': [{ char: '开', meaning: 'open' }, { char: '会', meaning: 'can' }],
  '开车': [{ char: '开', meaning: 'open' }, { char: '车', meaning: 'vehicle' }],
  '图书馆': [{ char: '图', meaning: 'picture' }, { char: '书', meaning: 'book' }, { char: '馆', meaning: 'hall' }],
  '奶奶': [{ char: '奶', meaning: 'milk' }, { char: '奶', meaning: 'milk' }],
  '开玩笑': [{ char: '开', meaning: 'open' }, { char: '玩', meaning: 'play' }, { char: '笑', meaning: 'laugh' }],
  '先生': [{ char: '先', meaning: 'first' }, { char: '生', meaning: 'life' }],
  '那些': [{ char: '那', meaning: 'that' }, { char: '些', meaning: 'some' }],
  '正在': [{ char: '正', meaning: 'just' }, { char: '在', meaning: 'at' }],
  '工作': [{ char: '工', meaning: 'work' }, { char: '作', meaning: 'make' }],
  '姐姐': [{ char: '姐', meaning: 'older sister' }, { char: '姐', meaning: 'older sister' }],
  '工人': [{ char: '工', meaning: 'work' }, { char: '人', meaning: 'person' }],
  '见面': [{ char: '见', meaning: 'see' }, { char: '面', meaning: 'face' }],
  '最好': [{ char: '最', meaning: 'most' }, { char: '好', meaning: 'good' }],
  '现在': [{ char: '现', meaning: 'appear' }, { char: '在', meaning: 'at' }],
  '最后': [{ char: '最', meaning: 'most' }, { char: '后', meaning: 'after' }],
  '明年': [{ char: '明', meaning: 'bright' }, { char: '年', meaning: 'year' }],
  '房间': [{ char: '房', meaning: 'room' }, { char: '间', meaning: 'between' }],
  '明白': [{ char: '明', meaning: 'bright' }, { char: '白', meaning: 'white' }],
  '房子': [{ char: '房', meaning: 'room' }, { char: '子', meaning: 'child' }],
  '明天': [{ char: '明', meaning: 'bright' }, { char: '天', meaning: 'sky' }],
  '男朋友': [{ char: '男', meaning: 'male' }, { char: '朋', meaning: 'friend' }, { char: '友', meaning: 'friend' }],
  '去年': [{ char: '去', meaning: 'go' }, { char: '年', meaning: 'year' }],
  '衣服': [{ char: '衣', meaning: 'clothes' }, { char: '服', meaning: 'clothing' }],
  '病人': [{ char: '病', meaning: 'sick' }, { char: '人', meaning: 'person' }],
  '火车': [{ char: '火', meaning: 'fire' }, { char: '车', meaning: 'vehicle' }],
  '门口': [{ char: '门', meaning: 'door' }, { char: '口', meaning: 'mouth' }],
  '午饭': [{ char: '午', meaning: 'noon' }, { char: '饭', meaning: 'meal' }],
  '门票': [{ char: '门', meaning: 'door' }, { char: '票', meaning: 'ticket' }],
  '听写': [{ char: '听', meaning: 'listen' }, { char: '写', meaning: 'write' }],
  '钱包': [{ char: '钱', meaning: 'money' }, { char: '包', meaning: 'bag' }],
  '小学生': [{ char: '小', meaning: 'small' }, { char: '学', meaning: 'study' }, { char: '生', meaning: 'life' }],
  '小学': [{ char: '小', meaning: 'small' }, { char: '学', meaning: 'study' }],
  '地上': [{ char: '地', meaning: 'ground' }, { char: '上', meaning: 'on' }],
  '水果': [{ char: '水', meaning: 'water' }, { char: '果', meaning: 'fruit' }],
  '小时': [{ char: '小', meaning: 'small' }, { char: '时', meaning: 'time' }],
  '地点': [{ char: '地', meaning: 'ground' }, { char: '点', meaning: 'point' }],
  '小姐': [{ char: '小', meaning: 'small' }, { char: '姐', meaning: 'older sister' }],
  '地图': [{ char: '地', meaning: 'ground' }, { char: '图', meaning: 'picture' }],
  '请假': [{ char: '请', meaning: 'please' }, { char: '假', meaning: 'fake' }],
  '请问': [{ char: '请', meaning: 'please' }, { char: '问', meaning: 'ask' }],
  '地方': [{ char: '地', meaning: 'ground' }, { char: '方', meaning: 'direction' }],
  '他们': [{ char: '他', meaning: 'he' }, { char: '们', meaning: '(plural)' }],
  '谢谢': [{ char: '谢', meaning: 'thank' }, { char: '谢', meaning: 'thank' }],
  '准备': [{ char: '准', meaning: 'accurate' }, { char: '备', meaning: 'prepare' }],
  '怎么': [{ char: '怎', meaning: 'how' }, { char: '么', meaning: '(particle)' }],
  '考试': [{ char: '考', meaning: 'test' }, { char: '试', meaning: 'try' }],
  '多少': [{ char: '多', meaning: 'many' }, { char: '少', meaning: 'few' }],
  '牛奶': [{ char: '牛', meaning: 'cow' }, { char: '奶', meaning: 'milk' }],
  '天气': [{ char: '天', meaning: 'sky' }, { char: '气', meaning: 'air' }],
  '马上': [{ char: '马', meaning: 'horse' }, { char: '上', meaning: 'on' }],
  '上午': [{ char: '上', meaning: 'on' }, { char: '午', meaning: 'noon' }],
  '白天': [{ char: '白', meaning: 'white' }, { char: '天', meaning: 'sky' }],
  '马路': [{ char: '马', meaning: 'horse' }, { char: '路', meaning: 'road' }],
  '上次': [{ char: '上', meaning: 'on' }, { char: '次', meaning: 'time (occurrence)' }],
  '汽车': [{ char: '汽', meaning: 'steam' }, { char: '车', meaning: 'vehicle' }],
  '上边': [{ char: '上', meaning: 'on' }, { char: '边', meaning: 'side' }],
  '知识': [{ char: '知', meaning: 'know' }, { char: '识', meaning: 'knowledge' }],
  '上课': [{ char: '上', meaning: 'on' }, { char: '课', meaning: 'lesson' }],
  '上车': [{ char: '上', meaning: 'on' }, { char: '车', meaning: 'vehicle' }],
  '知道': [{ char: '知', meaning: 'know' }, { char: '道', meaning: 'way' }],
  '回答': [{ char: '回', meaning: 'return' }, { char: '答', meaning: 'answer' }],
  '什么': [{ char: '什', meaning: 'what' }, { char: '么', meaning: '(particle)' }],
  '回来': [{ char: '回', meaning: 'return' }, { char: '来', meaning: 'come' }],
  '干净': [{ char: '干', meaning: 'dry' }, { char: '净', meaning: 'clean' }],
  '早饭': [{ char: '早', meaning: 'early' }, { char: '饭', meaning: 'meal' }],
  '朋友': [{ char: '朋', meaning: 'friend' }, { char: '友', meaning: 'friend' }],
  '干什么': [{ char: '干', meaning: 'dry' }, { char: '什', meaning: 'what' }, { char: '么', meaning: '(particle)' }],
  '早上': [{ char: '早', meaning: 'early' }, { char: '上', meaning: 'on' }],
  '介绍': [{ char: '介', meaning: 'introduce' }, { char: '绍', meaning: 'continue' }],
  '喜欢': [{ char: '喜', meaning: 'happy' }, { char: '欢', meaning: 'joy' }],
  '不客气': [{ char: '不', meaning: 'not' }, { char: '客', meaning: 'guest' }, { char: '气', meaning: 'air' }],
  '那边': [{ char: '那', meaning: 'that' }, { char: '边', meaning: 'side' }],
  '爸爸': [{ char: '爸', meaning: 'dad' }, { char: '爸', meaning: 'dad' }],
  '不对': [{ char: '不', meaning: 'not' }, { char: '对', meaning: 'right' }],
  '一会儿': [{ char: '一', meaning: 'one' }, { char: '会', meaning: 'can' }, { char: '儿', meaning: '(suffix)' }],
  '不大': [{ char: '不', meaning: 'not' }, { char: '大', meaning: 'big' }],
  '别人': [{ char: '别', meaning: 'don\'t' }, { char: '人', meaning: 'person' }],
  '身上': [{ char: '身', meaning: 'body' }, { char: '上', meaning: 'on' }],
  '大学生': [{ char: '大', meaning: 'big' }, { char: '学', meaning: 'study' }, { char: '生', meaning: 'life' }],
  '中学': [{ char: '中', meaning: 'middle' }, { char: '学', meaning: 'study' }],
  '半天': [{ char: '半', meaning: 'half' }, { char: '天', meaning: 'sky' }],
  '看见': [{ char: '看', meaning: 'see' }, { char: '见', meaning: 'see' }],
  '请进': [{ char: '请', meaning: 'please' }, { char: '进', meaning: 'enter' }],
  '记住': [{ char: '记', meaning: 'remember' }, { char: '住', meaning: 'live' }],
  '上网': [{ char: '上', meaning: 'on' }, { char: '网', meaning: 'network' }],
  '这里': [{ char: '这', meaning: 'this' }, { char: '里', meaning: 'inside' }],
  '起来': [{ char: '起', meaning: 'rise' }, { char: '来', meaning: 'come' }],
  '一下儿': [{ char: '一', meaning: 'one' }, { char: '下', meaning: 'off' }, { char: '儿', meaning: '(suffix)' }],
  '那儿': [{ char: '那', meaning: 'that' }, { char: '儿', meaning: '(suffix)' }],
  '听见': [{ char: '听', meaning: 'listen' }, { char: '见', meaning: 'see' }],
  '回家': [{ char: '回', meaning: 'return' }, { char: '家', meaning: 'home' }],
  '哪儿': [{ char: '哪', meaning: 'which' }, { char: '儿', meaning: '(suffix)' }],
  '一块儿': [{ char: '一', meaning: 'one' }, { char: '块', meaning: 'yuan' }, { char: '儿', meaning: '(suffix)' }],
  '下车': [{ char: '下', meaning: 'off' }, { char: '车', meaning: 'vehicle' }],
  '星期天': [{ char: '星', meaning: 'star' }, { char: '期', meaning: 'period' }, { char: '天', meaning: 'sky' }],
  '电视机': [{ char: '电', meaning: 'electric' }, { char: '视', meaning: 'view' }, { char: '机', meaning: 'machine' }],
  '女生': [{ char: '女', meaning: 'female' }, { char: '生', meaning: 'life' }],
  '有的': [{ char: '有', meaning: 'have' }, { char: '的', meaning: '(possessive)' }],
  '时候': [{ char: '时', meaning: 'time' }, { char: '候', meaning: 'time' }],
  '外语': [{ char: '外', meaning: 'outside' }, { char: '语', meaning: 'language' }],
  '没事儿': [{ char: '没', meaning: 'not' }, { char: '事', meaning: 'matter' }, { char: '儿', meaning: '(suffix)' }],
  '汉语': [{ char: '汉', meaning: 'Chinese' }, { char: '语', meaning: 'language' }],
  '男生': [{ char: '男', meaning: 'male' }, { char: '生', meaning: 'life' }],
  '小孩儿': [{ char: '小', meaning: 'small' }, { char: '孩', meaning: 'child' }, { char: '儿', meaning: '(suffix)' }],
  '学习': [{ char: '学', meaning: 'study' }, { char: '习', meaning: 'practice' }],
  '网上': [{ char: '网', meaning: 'network' }, { char: '上', meaning: 'on' }],
  '看到': [{ char: '看', meaning: 'see' }, { char: '到', meaning: 'reach' }],
  '中间': [{ char: '中', meaning: 'middle' }, { char: '间', meaning: 'between' }],
  '上学': [{ char: '上', meaning: 'on' }, { char: '学', meaning: 'study' }],
  '全家': [{ char: '全', meaning: 'all' }, { char: '家', meaning: 'home' }],
  '刚刚': [{ char: '刚', meaning: 'just' }, { char: '刚', meaning: 'just' }],
  '怎么样': [{ char: '怎', meaning: 'how' }, { char: '么', meaning: '(particle)' }, { char: '样', meaning: 'kind' }],
  '绿色': [{ char: '绿', meaning: 'green' }, { char: '色', meaning: 'color' }],
  '讲话': [{ char: '讲', meaning: 'speak' }, { char: '话', meaning: 'speech' }],
  '练习': [{ char: '练', meaning: 'practice' }, { char: '习', meaning: 'practice' }],
  '黑色': [{ char: '黑', meaning: 'black' }, { char: '色', meaning: 'color' }],
  '银行卡': [{ char: '银', meaning: 'silver' }, { char: '行', meaning: 'go' }, { char: '卡', meaning: 'card' }],
  '出国': [{ char: '出', meaning: 'out' }, { char: '国', meaning: 'country' }],
  '感觉': [{ char: '感', meaning: 'feel' }, { char: '觉', meaning: 'feel' }],
  '瓶子': [{ char: '瓶', meaning: 'bottle' }, { char: '子', meaning: 'child' }],
  '红色': [{ char: '红', meaning: 'red' }, { char: '色', meaning: 'color' }],
  '西医': [{ char: '西', meaning: 'west' }, { char: '医', meaning: 'doctor' }],
  '蓝色': [{ char: '蓝', meaning: 'blue' }, { char: '色', meaning: 'color' }],
  '大多数': [{ char: '大', meaning: 'big' }, { char: '多', meaning: 'many' }, { char: '数', meaning: 'number' }],
  '画儿': [{ char: '画', meaning: 'painting' }, { char: '儿', meaning: '(suffix)' }],
  '组长': [{ char: '组', meaning: 'group' }, { char: '长', meaning: 'long' }],
  '黄色': [{ char: '黄', meaning: 'yellow' }, { char: '色', meaning: 'color' }],
  '春天': [{ char: '春', meaning: 'spring' }, { char: '天', meaning: 'sky' }],
  '改变': [{ char: '改', meaning: 'change' }, { char: '变', meaning: 'change' }],
  '接着': [{ char: '接', meaning: 'receive' }, { char: '着', meaning: '(-ing)' }],
  '好人': [{ char: '好', meaning: 'good' }, { char: '人', meaning: 'person' }],
  '但是': [{ char: '但', meaning: 'but' }, { char: '是', meaning: 'be' }],
  '碰到': [{ char: '碰', meaning: 'bump' }, { char: '到', meaning: 'reach' }],
  '中医': [{ char: '中', meaning: 'middle' }, { char: '医', meaning: 'doctor' }],
  '例子': [{ char: '例', meaning: 'example' }, { char: '子', meaning: 'child' }],
  '交给': [{ char: '交', meaning: 'hand over' }, { char: '给', meaning: 'give' }],
  '成为': [{ char: '成', meaning: 'finish' }, { char: '为', meaning: 'for' }],
  '英语': [{ char: '英', meaning: 'brave' }, { char: '语', meaning: 'language' }],
  '笑话儿': [{ char: '笑', meaning: 'laugh' }, { char: '话', meaning: 'speech' }, { char: '儿', meaning: '(suffix)' }],
  '眼睛': [{ char: '眼', meaning: 'eye' }, { char: '睛', meaning: 'eye' }],
  '公交车': [{ char: '公', meaning: 'public' }, { char: '交', meaning: 'hand over' }, { char: '车', meaning: 'vehicle' }],
  '晴天': [{ char: '晴', meaning: 'sunny' }, { char: '天', meaning: 'sky' }],
  '留下': [{ char: '留', meaning: 'stay' }, { char: '下', meaning: 'off' }],
  '节日': [{ char: '节', meaning: 'festival' }, { char: '日', meaning: 'day' }],
  '夜里': [{ char: '夜', meaning: 'night' }, { char: '里', meaning: 'inside' }],
  '心中': [{ char: '心', meaning: 'heart' }, { char: '中', meaning: 'middle' }],
  '晚会': [{ char: '晚', meaning: 'late' }, { char: '会', meaning: 'can' }],
  '咱们': [{ char: '咱', meaning: 'we' }, { char: '们', meaning: '(plural)' }],
  '骑车': [{ char: '骑', meaning: 'ride' }, { char: '车', meaning: 'vehicle' }],
  '地铁站': [{ char: '地', meaning: 'ground' }, { char: '铁', meaning: 'iron' }, { char: '站', meaning: 'stand' }],
  '或者': [{ char: '或', meaning: 'or' }, { char: '者', meaning: '-er (suffix)' }],
  '多么': [{ char: '多', meaning: 'many' }, { char: '么', meaning: '(particle)' }],
  '院子': [{ char: '院', meaning: 'courtyard' }, { char: '子', meaning: 'child' }],
  '全体': [{ char: '全', meaning: 'all' }, { char: '体', meaning: 'body' }],
  '词语': [{ char: '词', meaning: 'word' }, { char: '语', meaning: 'language' }],
  '通过': [{ char: '通', meaning: 'through' }, { char: '过', meaning: 'pass' }],
  '带来': [{ char: '带', meaning: 'bring' }, { char: '来', meaning: 'come' }],
  '懂得': [{ char: '懂', meaning: 'understand' }, { char: '得', meaning: 'get' }],
  '同样': [{ char: '同', meaning: 'same' }, { char: '样', meaning: 'kind' }],
  '那时候': [{ char: '那', meaning: 'that' }, { char: '时', meaning: 'time' }, { char: '候', meaning: 'time' }],
  '挺好': [{ char: '挺', meaning: 'quite' }, { char: '好', meaning: 'good' }],
  '越来越': [{ char: '越', meaning: 'the more...' }, { char: '来', meaning: 'come' }, { char: '越', meaning: 'the more...' }],
  '那样': [{ char: '那', meaning: 'that' }, { char: '样', meaning: 'kind' }],
  '草地': [{ char: '草', meaning: 'grass' }, { char: '地', meaning: 'ground' }],
  '常用': [{ char: '常', meaning: 'often' }, { char: '用', meaning: 'use' }],
  '句子': [{ char: '句', meaning: 'sentence' }, { char: '子', meaning: 'child' }],
  '名称': [{ char: '名', meaning: 'name' }, { char: '称', meaning: 'call' }],
  '这样': [{ char: '这', meaning: 'this' }, { char: '样', meaning: 'kind' }],
  '座位': [{ char: '座', meaning: 'seat' }, { char: '位', meaning: 'position' }],
  '高中': [{ char: '高', meaning: 'tall' }, { char: '中', meaning: 'middle' }],
  '走进': [{ char: '走', meaning: 'walk' }, { char: '进', meaning: 'enter' }],
  '气温': [{ char: '气', meaning: 'air' }, { char: '温', meaning: 'warm' }],
  '道路': [{ char: '道', meaning: 'way' }, { char: '路', meaning: 'road' }],
  '队长': [{ char: '队', meaning: 'team' }, { char: '长', meaning: 'long' }],
  '体育馆': [{ char: '体', meaning: 'body' }, { char: '育', meaning: 'educate' }, { char: '馆', meaning: 'hall' }],
  '离开': [{ char: '离', meaning: 'from' }, { char: '开', meaning: 'open' }],
  '完全': [{ char: '完', meaning: 'finish' }, { char: '全', meaning: 'all' }],
  '叫作': [{ char: '叫', meaning: 'call' }, { char: '作', meaning: 'make' }],
  '椅子': [{ char: '椅', meaning: 'chair' }, { char: '子', meaning: 'child' }],
  '完成': [{ char: '完', meaning: 'finish' }, { char: '成', meaning: 'finish' }],
  '青少年': [{ char: '青', meaning: 'youth' }, { char: '少', meaning: 'few' }, { char: '年', meaning: 'year' }],
  '正确': [{ char: '正', meaning: 'just' }, { char: '确', meaning: 'certain' }],
  '愿意': [{ char: '愿', meaning: 'wish' }, { char: '意', meaning: 'meaning' }],
  '青年': [{ char: '青', meaning: 'youth' }, { char: '年', meaning: 'year' }],
  '正是': [{ char: '正', meaning: 'just' }, { char: '是', meaning: 'be' }],
  '温度': [{ char: '温', meaning: 'warm' }, { char: '度', meaning: 'degree' }],
  '休假': [{ char: '休', meaning: 'rest' }, { char: '假', meaning: 'fake' }],
  '重新': [{ char: '重', meaning: 'heavy' }, { char: '新', meaning: 'new' }],
  '正常': [{ char: '正', meaning: 'just' }, { char: '常', meaning: 'often' }],
  '便宜': [{ char: '便', meaning: 'convenient' }, { char: '宜', meaning: 'suitable' }],
  '重复': [{ char: '重', meaning: 'heavy' }, { char: '复', meaning: 'repeat' }],
  '正好': [{ char: '正', meaning: 'just' }, { char: '好', meaning: 'good' }],
  '字典': [{ char: '字', meaning: 'character' }, { char: '典', meaning: 'canon' }],
  '重点': [{ char: '重', meaning: 'heavy' }, { char: '点', meaning: 'point' }],
  '点头': [{ char: '点', meaning: 'point' }, { char: '头', meaning: 'head' }],
  '重视': [{ char: '重', meaning: 'heavy' }, { char: '视', meaning: 'view' }],
  '习惯': [{ char: '习', meaning: 'practice' }, { char: '惯', meaning: 'accustom' }],
  '许多': [{ char: '许', meaning: 'allow' }, { char: '多', meaning: 'many' }],
  '观点': [{ char: '观', meaning: 'view' }, { char: '点', meaning: 'point' }],
  '头发': [{ char: '头', meaning: 'head' }, { char: '发', meaning: 'send' }],
  '新闻': [{ char: '新', meaning: 'new' }, { char: '闻', meaning: 'smell' }],
  '平时': [{ char: '平', meaning: 'level' }, { char: '时', meaning: 'time' }],
  '事情': [{ char: '事', meaning: 'matter' }, { char: '情', meaning: 'feeling' }],
  '方面': [{ char: '方', meaning: 'direction' }, { char: '面', meaning: 'face' }],
  '平常': [{ char: '平', meaning: 'level' }, { char: '常', meaning: 'often' }],
  '也许': [{ char: '也', meaning: 'also' }, { char: '许', meaning: 'allow' }],
  '平等': [{ char: '平', meaning: 'level' }, { char: '等', meaning: 'wait' }],
  '方向': [{ char: '方', meaning: 'direction' }, { char: '向', meaning: 'towards' }],
  '直接': [{ char: '直', meaning: 'straight' }, { char: '接', meaning: 'receive' }],
  '平安': [{ char: '平', meaning: 'level' }, { char: '安', meaning: 'safe' }],
  '方便面': [{ char: '方', meaning: 'direction' }, { char: '便', meaning: 'convenient' }, { char: '面', meaning: 'face' }],
  '方法': [{ char: '方', meaning: 'direction' }, { char: '法', meaning: 'law' }],
  '地球': [{ char: '地', meaning: 'ground' }, { char: '球', meaning: 'ball' }],
  '方便': [{ char: '方', meaning: 'direction' }, { char: '便', meaning: 'convenient' }],
  '已经': [{ char: '已', meaning: 'already' }, { char: '经', meaning: 'pass' }],
  '信心': [{ char: '信', meaning: 'trust' }, { char: '心', meaning: 'heart' }],
  '原因': [{ char: '原', meaning: 'original' }, { char: '因', meaning: 'because' }],
  '信息': [{ char: '信', meaning: 'trust' }, { char: '息', meaning: 'breath' }],
  '国际': [{ char: '国', meaning: 'country' }, { char: '际', meaning: 'border' }],
  '信用卡': [{ char: '信', meaning: 'trust' }, { char: '用', meaning: 'use' }, { char: '卡', meaning: 'card' }],
  '原来': [{ char: '原', meaning: 'original' }, { char: '来', meaning: 'come' }],
  '信号': [{ char: '信', meaning: 'trust' }, { char: '号', meaning: 'number' }],
  '筷子': [{ char: '筷', meaning: 'chopstick' }, { char: '子', meaning: 'child' }],
  '药店': [{ char: '药', meaning: 'medicine' }, { char: '店', meaning: 'shop' }],
  '放下': [{ char: '放', meaning: 'put' }, { char: '下', meaning: 'off' }],
  '药片': [{ char: '药', meaning: 'medicine' }, { char: '片', meaning: 'slice' }],
  '排球': [{ char: '排', meaning: 'row' }, { char: '球', meaning: 'ball' }],
  '放心': [{ char: '放', meaning: 'put' }, { char: '心', meaning: 'heart' }],
  '药水': [{ char: '药', meaning: 'medicine' }, { char: '水', meaning: 'water' }],
  '排队': [{ char: '排', meaning: 'row' }, { char: '队', meaning: 'team' }],
  '为什么': [{ char: '为', meaning: 'for' }, { char: '什', meaning: 'what' }, { char: '么', meaning: '(particle)' }],
  '音乐会': [{ char: '音', meaning: 'sound' }, { char: '乐', meaning: 'happy' }, { char: '会', meaning: 'can' }],
  '来自': [{ char: '来', meaning: 'come' }, { char: '自', meaning: 'self' }],
  '音节': [{ char: '音', meaning: 'sound' }, { char: '节', meaning: 'festival' }],
  '考生': [{ char: '考', meaning: 'test' }, { char: '生', meaning: 'life' }],
  '音乐': [{ char: '音', meaning: 'sound' }, { char: '乐', meaning: 'happy' }],
  '黑板': [{ char: '黑', meaning: 'black' }, { char: '板', meaning: 'board' }],
  '顾客': [{ char: '顾', meaning: 'look after' }, { char: '客', meaning: 'guest' }],
  '客人': [{ char: '客', meaning: 'guest' }, { char: '人', meaning: 'person' }],
  '发现': [{ char: '发', meaning: 'send' }, { char: '现', meaning: 'appear' }],
  '机会': [{ char: '机', meaning: 'machine' }, { char: '会', meaning: 'can' }],
  '身边': [{ char: '身', meaning: 'body' }, { char: '边', meaning: 'side' }],
  '对面': [{ char: '对', meaning: 'right' }, { char: '面', meaning: 'face' }],
  '周年': [{ char: '周', meaning: 'week' }, { char: '年', meaning: 'year' }],
  '对话': [{ char: '对', meaning: 'right' }, { char: '话', meaning: 'speech' }],
  '活动': [{ char: '活', meaning: 'live' }, { char: '动', meaning: 'move' }],
  '周末': [{ char: '周', meaning: 'week' }, { char: '末', meaning: 'end' }],
  '颜色': [{ char: '颜', meaning: 'face' }, { char: '色', meaning: 'color' }],
  '出口': [{ char: '出', meaning: 'out' }, { char: '口', meaning: 'mouth' }],
  '夏天': [{ char: '夏', meaning: 'summer' }, { char: '天', meaning: 'sky' }],
  '出生': [{ char: '出', meaning: 'out' }, { char: '生', meaning: 'life' }],
  '动物园': [{ char: '动', meaning: 'move' }, { char: '物', meaning: 'thing' }, { char: '园', meaning: 'garden' }],
  '出院': [{ char: '出', meaning: 'out' }, { char: '院', meaning: 'courtyard' }],
  '意思': [{ char: '意', meaning: 'meaning' }, { char: '思', meaning: 'thought' }],
  '出发': [{ char: '出', meaning: 'out' }, { char: '发', meaning: 'send' }],
  '努力': [{ char: '努', meaning: 'exert' }, { char: '力', meaning: 'force' }],
  '出租车': [{ char: '出', meaning: 'out' }, { char: '租', meaning: 'rent' }, { char: '车', meaning: 'vehicle' }],
  '出租': [{ char: '出', meaning: 'out' }, { char: '租', meaning: 'rent' }],
  '动物': [{ char: '动', meaning: 'move' }, { char: '物', meaning: 'thing' }],
  '饭馆': [{ char: '饭', meaning: 'meal' }, { char: '馆', meaning: 'hall' }],
  '出现': [{ char: '出', meaning: 'out' }, { char: '现', meaning: 'appear' }],
  '意见': [{ char: '意', meaning: 'meaning' }, { char: '见', meaning: 'see' }],
  '后来': [{ char: '后', meaning: 'after' }, { char: '来', meaning: 'come' }],
  '单位': [{ char: '单', meaning: 'single' }, { char: '位', meaning: 'position' }],
  '以前': [{ char: '以', meaning: 'by' }, { char: '前', meaning: 'front' }],
  '以下': [{ char: '以', meaning: 'by' }, { char: '下', meaning: 'off' }],
  '认为': [{ char: '认', meaning: 'recognize' }, { char: '为', meaning: 'for' }],
  '以后': [{ char: '以', meaning: 'by' }, { char: '后', meaning: 'after' }],
  '市长': [{ char: '市', meaning: 'city' }, { char: '长', meaning: 'long' }],
  '以上': [{ char: '以', meaning: 'by' }, { char: '上', meaning: 'on' }],
  '以外': [{ char: '以', meaning: 'by' }, { char: '外', meaning: 'outside' }],
  '水平': [{ char: '水', meaning: 'water' }, { char: '平', meaning: 'level' }],
  '以为': [{ char: '以', meaning: 'by' }, { char: '为', meaning: 'for' }],
  '什么样': [{ char: '什', meaning: 'what' }, { char: '么', meaning: '(particle)' }, { char: '样', meaning: 'kind' }],
  '关心': [{ char: '关', meaning: 'close' }, { char: '心', meaning: 'heart' }],
  '办法': [{ char: '办', meaning: 'handle' }, { char: '法', meaning: 'law' }],
  '广告': [{ char: '广', meaning: 'wide' }, { char: '告', meaning: 'tell' }],
  '感谢': [{ char: '感', meaning: 'feel' }, { char: '谢', meaning: 'thank' }],
  '办公室': [{ char: '办', meaning: 'handle' }, { char: '公', meaning: 'public' }, { char: '室', meaning: 'room' }],
  '关机': [{ char: '关', meaning: 'close' }, { char: '机', meaning: 'machine' }],
  '广场': [{ char: '广', meaning: 'wide' }, { char: '场', meaning: 'field' }],
  '感动': [{ char: '感', meaning: 'feel' }, { char: '动', meaning: 'move' }],
  '网站': [{ char: '网', meaning: 'network' }, { char: '站', meaning: 'stand' }],
  '参观': [{ char: '参', meaning: 'participate' }, { char: '观', meaning: 'view' }],
  '参加': [{ char: '参', meaning: 'participate' }, { char: '加', meaning: 'add' }],
  '网球': [{ char: '网', meaning: 'network' }, { char: '球', meaning: 'ball' }],
  '清楚': [{ char: '清', meaning: 'clear' }, { char: '楚', meaning: 'clear' }],
  '收入': [{ char: '收', meaning: 'receive' }, { char: '入', meaning: 'enter' }],
  '西方': [{ char: '西', meaning: 'west' }, { char: '方', meaning: 'direction' }],
  '西南': [{ char: '西', meaning: 'west' }, { char: '南', meaning: 'south' }],
  '收到': [{ char: '收', meaning: 'receive' }, { char: '到', meaning: 'reach' }],
  '西北': [{ char: '西', meaning: 'west' }, { char: '北', meaning: 'north' }],
  '护照': [{ char: '护', meaning: 'guard' }, { char: '照', meaning: 'shine' }],
  '必须': [{ char: '必', meaning: 'must' }, { char: '须', meaning: 'must' }],
  '回国': [{ char: '回', meaning: 'return' }, { char: '国', meaning: 'country' }],
  '的话': [{ char: '的', meaning: '(possessive)' }, { char: '话', meaning: 'speech' }],
  '能够': [{ char: '能', meaning: 'can' }, { char: '够', meaning: 'enough' }],
  '使用': [{ char: '使', meaning: 'make' }, { char: '用', meaning: 'use' }],
  '个子': [{ char: '个', meaning: '(MW)' }, { char: '子', meaning: 'child' }],
  '多云': [{ char: '多', meaning: 'many' }, { char: '云', meaning: 'cloud' }],
  '从小': [{ char: '从', meaning: 'from' }, { char: '小', meaning: 'small' }],
  '多数': [{ char: '多', meaning: 'many' }, { char: '数', meaning: 'number' }],
  '说明': [{ char: '说', meaning: 'speak' }, { char: '明', meaning: 'bright' }],
  '月亮': [{ char: '月', meaning: 'month' }, { char: '亮', meaning: 'bright' }],
  '不但': [{ char: '不', meaning: 'not' }, { char: '但', meaning: 'but' }],
  '声音': [{ char: '声', meaning: 'sound' }, { char: '音', meaning: 'sound' }],
  '不一定': [{ char: '不', meaning: 'not' }, { char: '一', meaning: 'one' }, { char: '定', meaning: 'settle' }],
  '大家': [{ char: '大', meaning: 'big' }, { char: '家', meaning: 'home' }],
  '不如': [{ char: '不', meaning: 'not' }, { char: '如', meaning: 'like' }],
  '不久': [{ char: '不', meaning: 'not' }, { char: '久', meaning: 'long (time)' }],
  '大衣': [{ char: '大', meaning: 'big' }, { char: '衣', meaning: 'clothes' }],
  '不行': [{ char: '不', meaning: 'not' }, { char: '行', meaning: 'go' }],
  '教学': [{ char: '教', meaning: 'teach' }, { char: '学', meaning: 'study' }],
  '大量': [{ char: '大', meaning: 'big' }, { char: '量', meaning: 'measure' }],
  '不过': [{ char: '不', meaning: 'not' }, { char: '过', meaning: 'pass' }],
  '教室': [{ char: '教', meaning: 'teach' }, { char: '室', meaning: 'room' }],
  '不太': [{ char: '不', meaning: 'not' }, { char: '太', meaning: 'too' }],
  '大小': [{ char: '大', meaning: 'big' }, { char: '小', meaning: 'small' }],
  '不错': [{ char: '不', meaning: 'not' }, { char: '错', meaning: 'wrong' }],
  '不够': [{ char: '不', meaning: 'not' }, { char: '够', meaning: 'enough' }],
  '月份': [{ char: '月', meaning: 'month' }, { char: '份', meaning: 'portion' }],
  '不少': [{ char: '不', meaning: 'not' }, { char: '少', meaning: 'few' }],
  '大人': [{ char: '大', meaning: 'big' }, { char: '人', meaning: 'person' }],
  '不一会儿': [{ char: '不', meaning: 'not' }, { char: '一', meaning: 'one' }, { char: '会', meaning: 'can' }, { char: '儿', meaning: '(suffix)' }],
  '大海': [{ char: '大', meaning: 'big' }, { char: '海', meaning: 'sea' }],
  '不满': [{ char: '不', meaning: 'not' }, { char: '满', meaning: 'full' }],
  '大声': [{ char: '大', meaning: 'big' }, { char: '声', meaning: 'sound' }],
  '不同': [{ char: '不', meaning: 'not' }, { char: '同', meaning: 'same' }],
  '大大': [{ char: '大', meaning: 'big' }, { char: '大', meaning: 'big' }],
  '不要': [{ char: '不', meaning: 'not' }, { char: '要', meaning: 'want' }],
  '大自然': [{ char: '大', meaning: 'big' }, { char: '自', meaning: 'self' }, { char: '然', meaning: 'so' }],
  '不好意思': [{ char: '不', meaning: 'not' }, { char: '好', meaning: 'good' }, { char: '意', meaning: 'meaning' }, { char: '思', meaning: 'thought' }],
  '大门': [{ char: '大', meaning: 'big' }, { char: '门', meaning: 'door' }],
  '教育': [{ char: '教', meaning: 'teach' }, { char: '育', meaning: 'educate' }],
  '院长': [{ char: '院', meaning: 'courtyard' }, { char: '长', meaning: 'long' }],
  '到处': [{ char: '到', meaning: 'reach' }, { char: '处', meaning: 'handle' }],
  '教师': [{ char: '教', meaning: 'teach' }, { char: '师', meaning: 'teacher' }],
  '画家': [{ char: '画', meaning: 'painting' }, { char: '家', meaning: 'home' }],
  '应该': [{ char: '应', meaning: 'should' }, { char: '该', meaning: 'should' }],
  '所有': [{ char: '所', meaning: 'place (measure)' }, { char: '有', meaning: 'have' }],
  '行为': [{ char: '行', meaning: 'go' }, { char: '为', meaning: 'for' }],
  '真正': [{ char: '真', meaning: 'true' }, { char: '正', meaning: 'just' }],
  '所以': [{ char: '所', meaning: 'place (measure)' }, { char: '以', meaning: 'by' }],
  '行人': [{ char: '行', meaning: 'go' }, { char: '人', meaning: 'person' }],
  '分数': [{ char: '分', meaning: 'minute' }, { char: '数', meaning: 'number' }],
  '然后': [{ char: '然', meaning: 'so' }, { char: '后', meaning: 'after' }],
  '分钟': [{ char: '分', meaning: 'minute' }, { char: '钟', meaning: 'clock' }],
  '行动': [{ char: '行', meaning: 'go' }, { char: '动', meaning: 'move' }],
  '分开': [{ char: '分', meaning: 'minute' }, { char: '开', meaning: 'open' }],
  '笔记': [{ char: '笔', meaning: 'pen' }, { char: '记', meaning: 'remember' }],
  '想法': [{ char: '想', meaning: 'think' }, { char: '法', meaning: 'law' }],
  '笔记本': [{ char: '笔', meaning: 'pen' }, { char: '记', meaning: 'remember' }, { char: '本', meaning: 'measure word (book' }],
  '想起': [{ char: '想', meaning: 'think' }, { char: '起', meaning: 'rise' }],
  '干活儿': [{ char: '干', meaning: 'dry' }, { char: '活', meaning: 'live' }, { char: '儿', meaning: '(suffix)' }],
  '想到': [{ char: '想', meaning: 'think' }, { char: '到', meaning: 'reach' }],
  '干杯': [{ char: '干', meaning: 'dry' }, { char: '杯', meaning: 'cup' }],
  '只能': [{ char: '只', meaning: 'only' }, { char: '能', meaning: 'can' }],
  '就要': [{ char: '就', meaning: 'then' }, { char: '要', meaning: 'want' }],
  '部分': [{ char: '部', meaning: 'part' }, { char: '分', meaning: 'minute' }],
  '只要': [{ char: '只', meaning: 'only' }, { char: '要', meaning: 'want' }],
  '提到': [{ char: '提', meaning: 'raise' }, { char: '到', meaning: 'reach' }],
  '提出': [{ char: '提', meaning: 'raise' }, { char: '出', meaning: 'out' }],
  '超过': [{ char: '超', meaning: 'exceed' }, { char: '过', meaning: 'pass' }],
  '漂亮': [{ char: '漂', meaning: 'float' }, { char: '亮', meaning: 'bright' }],
  '提高': [{ char: '提', meaning: 'raise' }, { char: '高', meaning: 'tall' }],
  '超市': [{ char: '超', meaning: 'exceed' }, { char: '市', meaning: 'city' }],
  '运动': [{ char: '运', meaning: 'transport' }, { char: '动', meaning: 'move' }],
  '篮球': [{ char: '篮', meaning: 'basket' }, { char: '球', meaning: 'ball' }],
  '课堂': [{ char: '课', meaning: 'lesson' }, { char: '堂', meaning: 'hall' }],
  '海边': [{ char: '海', meaning: 'sea' }, { char: '边', meaning: 'side' }],
  '忽然': [{ char: '忽', meaning: 'sudden' }, { char: '然', meaning: 'so' }],
  '差不多': [{ char: '差', meaning: 'short of' }, { char: '不', meaning: 'not' }, { char: '多', meaning: 'many' }],
  '名单': [{ char: '名', meaning: 'name' }, { char: '单', meaning: 'single' }],
  '经理': [{ char: '经', meaning: 'pass' }, { char: '理', meaning: 'reason' }],
  '条件': [{ char: '条', meaning: 'strip (MW)' }, { char: '件', meaning: 'item' }],
  '经常': [{ char: '经', meaning: 'pass' }, { char: '常', meaning: 'often' }],
  '经过': [{ char: '经', meaning: 'pass' }, { char: '过', meaning: 'pass' }],
  '里头': [{ char: '里', meaning: 'inside' }, { char: '头', meaning: 'head' }],
  '组成': [{ char: '组', meaning: 'group' }, { char: '成', meaning: 'finish' }],
  '图片': [{ char: '图', meaning: 'picture' }, { char: '片', meaning: 'slice' }],
  '旅行': [{ char: '旅', meaning: 'travel' }, { char: '行', meaning: 'go' }],
  '礼物': [{ char: '礼', meaning: 'courtesy' }, { char: '物', meaning: 'thing' }],
  '旅客': [{ char: '旅', meaning: 'travel' }, { char: '客', meaning: 'guest' }],
  '旅游': [{ char: '旅', meaning: 'travel' }, { char: '游', meaning: 'swim' }],
  '普通话': [{ char: '普', meaning: 'common' }, { char: '通', meaning: 'through' }, { char: '话', meaning: 'speech' }],
  '小组': [{ char: '小', meaning: 'small' }, { char: '组', meaning: 'group' }],
  '普通': [{ char: '普', meaning: 'common' }, { char: '通', meaning: 'through' }],
  '小说': [{ char: '小', meaning: 'small' }, { char: '说', meaning: 'speak' }],
  '而且': [{ char: '而', meaning: 'and' }, { char: '且', meaning: 'moreover' }],
  '小心': [{ char: '小', meaning: 'small' }, { char: '心', meaning: 'heart' }],
  '南方': [{ char: '南', meaning: 'south' }, { char: '方', meaning: 'direction' }],
  '天上': [{ char: '天', meaning: 'sky' }, { char: '上', meaning: 'on' }],
  '小时候': [{ char: '小', meaning: 'small' }, { char: '时', meaning: 'time' }, { char: '候', meaning: 'time' }],
  '小声': [{ char: '小', meaning: 'small' }, { char: '声', meaning: 'sound' }],
  '表示': [{ char: '表', meaning: 'watch' }, { char: '示', meaning: 'show' }],
  '主要': [{ char: '主', meaning: 'main' }, { char: '要', meaning: 'want' }],
  '随便': [{ char: '随', meaning: 'follow' }, { char: '便', meaning: 'convenient' }],
  '送给': [{ char: '送', meaning: 'send' }, { char: '给', meaning: 'give' }],
  '主人': [{ char: '主', meaning: 'main' }, { char: '人', meaning: 'person' }],
  '随时': [{ char: '随', meaning: 'follow' }, { char: '时', meaning: 'time' }],
  '送到': [{ char: '送', meaning: 'send' }, { char: '到', meaning: 'reach' }],
  '比如说': [{ char: '比', meaning: 'than' }, { char: '如', meaning: 'like' }, { char: '说', meaning: 'speak' }],
  '东方': [{ char: '东', meaning: 'east' }, { char: '方', meaning: 'direction' }],
  '比如': [{ char: '比', meaning: 'than' }, { char: '如', meaning: 'like' }],
  '东北': [{ char: '东', meaning: 'east' }, { char: '北', meaning: 'north' }],
  '那么': [{ char: '那', meaning: 'that' }, { char: '么', meaning: '(particle)' }],
  '东南': [{ char: '东', meaning: 'east' }, { char: '南', meaning: 'south' }],
  '合适': [{ char: '合', meaning: 'close' }, { char: '适', meaning: 'suitable' }],
  '全国': [{ char: '全', meaning: 'all' }, { char: '国', meaning: 'country' }],
  '词典': [{ char: '词', meaning: 'word' }, { char: '典', meaning: 'canon' }],
  '司机': [{ char: '司', meaning: 'department' }, { char: '机', meaning: 'machine' }],
  '全年': [{ char: '全', meaning: 'all' }, { char: '年', meaning: 'year' }],
  '服务': [{ char: '服', meaning: 'clothing' }, { char: '务', meaning: 'affairs' }],
  '学期': [{ char: '学', meaning: 'study' }, { char: '期', meaning: 'period' }],
  '举行': [{ char: '举', meaning: 'lift' }, { char: '行', meaning: 'go' }],
  '请求': [{ char: '请', meaning: 'please' }, { char: '求', meaning: 'beg' }],
  '举手': [{ char: '举', meaning: 'lift' }, { char: '手', meaning: 'hand' }],
  '请客': [{ char: '请', meaning: 'please' }, { char: '客', meaning: 'guest' }],
  '这时候': [{ char: '这', meaning: 'this' }, { char: '时', meaning: 'time' }, { char: '候', meaning: 'time' }],
  '停车场': [{ char: '停', meaning: 'stop' }, { char: '车', meaning: 'vehicle' }, { char: '场', meaning: 'field' }],
  '做饭': [{ char: '做', meaning: 'do' }, { char: '饭', meaning: 'meal' }],
  '做法': [{ char: '做', meaning: 'do' }, { char: '法', meaning: 'law' }],
  '停车': [{ char: '停', meaning: 'stop' }, { char: '车', meaning: 'vehicle' }],
  '做到': [{ char: '做', meaning: 'do' }, { char: '到', meaning: 'reach' }],
  '北方': [{ char: '北', meaning: 'north' }, { char: '方', meaning: 'direction' }],
  '接受': [{ char: '接', meaning: 'receive' }, { char: '受', meaning: 'receive' }],
  '走开': [{ char: '走', meaning: 'walk' }, { char: '开', meaning: 'open' }],
  '零下': [{ char: '零', meaning: 'zero' }, { char: '下', meaning: 'off' }],
  '接到': [{ char: '接', meaning: 'receive' }, { char: '到', meaning: 'reach' }],
  '手表': [{ char: '手', meaning: 'hand' }, { char: '表', meaning: 'watch' }],
  '读音': [{ char: '读', meaning: 'read' }, { char: '音', meaning: 'sound' }],
  '因为': [{ char: '因', meaning: 'because' }, { char: '为', meaning: 'for' }],
  '其中': [{ char: '其', meaning: 'its' }, { char: '中', meaning: 'middle' }],
  '坏人': [{ char: '坏', meaning: 'bad' }, { char: '人', meaning: 'person' }],
  '其他': [{ char: '其', meaning: 'its' }, { char: '他', meaning: 'he' }],
  '通知': [{ char: '通', meaning: 'through' }, { char: '知', meaning: 'know' }],
  '坏处': [{ char: '坏', meaning: 'bad' }, { char: '处', meaning: 'handle' }],
  '好久': [{ char: '好', meaning: 'good' }, { char: '久', meaning: 'long (time)' }],
  '见过': [{ char: '见', meaning: 'see' }, { char: '过', meaning: 'pass' }],
  '好多': [{ char: '好', meaning: 'good' }, { char: '多', meaning: 'many' }],
  '科学': [{ char: '科', meaning: 'subject' }, { char: '学', meaning: 'study' }],
  '路边': [{ char: '路', meaning: 'road' }, { char: '边', meaning: 'side' }],
  '好像': [{ char: '好', meaning: 'good' }, { char: '像', meaning: 'resemble' }],
  '见到': [{ char: '见', meaning: 'see' }, { char: '到', meaning: 'reach' }],
  '好处': [{ char: '好', meaning: 'good' }, { char: '处', meaning: 'handle' }],
  '有意思': [{ char: '有', meaning: 'have' }, { char: '意', meaning: 'meaning' }, { char: '思', meaning: 'thought' }],
  '拿到': [{ char: '拿', meaning: 'take' }, { char: '到', meaning: 'reach' }],
  '有人': [{ char: '有', meaning: 'have' }, { char: '人', meaning: 'person' }],
  '相机': [{ char: '相', meaning: 'mutual' }, { char: '机', meaning: 'machine' }],
  '准确': [{ char: '准', meaning: 'accurate' }, { char: '确', meaning: 'certain' }],
  '有点儿': [{ char: '有', meaning: 'have' }, { char: '点', meaning: 'point' }, { char: '儿', meaning: '(suffix)' }],
  '拿出': [{ char: '拿', meaning: 'take' }, { char: '出', meaning: 'out' }],
  '有空儿': [{ char: '有', meaning: 'have' }, { char: '空', meaning: 'empty' }, { char: '儿', meaning: '(suffix)' }],
  '相信': [{ char: '相', meaning: 'mutual' }, { char: '信', meaning: 'trust' }],
  '当时': [{ char: '当', meaning: 'when' }, { char: '时', meaning: 'time' }],
  '星星': [{ char: '星', meaning: 'star' }, { char: '星', meaning: 'star' }],
  '相同': [{ char: '相', meaning: 'mutual' }, { char: '同', meaning: 'same' }],
  '虽然': [{ char: '虽', meaning: 'although' }, { char: '然', meaning: 'so' }],
  '年轻': [{ char: '年', meaning: 'year' }, { char: '轻', meaning: 'light' }],
  '洗衣机': [{ char: '洗', meaning: 'wash' }, { char: '衣', meaning: 'clothes' }, { char: '机', meaning: 'machine' }],
  '理想': [{ char: '理', meaning: 'reason' }, { char: '想', meaning: 'think' }],
  '年级': [{ char: '年', meaning: 'year' }, { char: '级', meaning: 'level' }],
  '洗澡': [{ char: '洗', meaning: 'wash' }, { char: '澡', meaning: 'bathe' }],
  '爱人': [{ char: '爱', meaning: 'love' }, { char: '人', meaning: 'person' }],
  '自行车': [{ char: '自', meaning: 'self' }, { char: '行', meaning: 'go' }, { char: '车', meaning: 'vehicle' }],
  '爱情': [{ char: '爱', meaning: 'love' }, { char: '情', meaning: 'feeling' }],
  '自己': [{ char: '自', meaning: 'self' }, { char: '己', meaning: 'self' }],
  '讨论': [{ char: '讨', meaning: 'discuss' }, { char: '论', meaning: 'theory' }],
  '自由': [{ char: '自', meaning: 'self' }, { char: '由', meaning: 'from' }],
  '球鞋': [{ char: '球', meaning: 'ball' }, { char: '鞋', meaning: 'shoes' }],
  '球场': [{ char: '球', meaning: 'ball' }, { char: '场', meaning: 'field' }],
  '爬山': [{ char: '爬', meaning: 'climb' }, { char: '山', meaning: 'mountain' }],
  '球队': [{ char: '球', meaning: 'ball' }, { char: '队', meaning: 'team' }],
  '菜单': [{ char: '菜', meaning: 'dish' }, { char: '单', meaning: 'single' }],
  '凉快': [{ char: '凉', meaning: 'cool' }, { char: '快', meaning: 'fast' }],
  '下周': [{ char: '下', meaning: 'off' }, { char: '周', meaning: 'week' }],
  '下雪': [{ char: '下', meaning: 'off' }, { char: '雪', meaning: 'snow' }],
  '少年': [{ char: '少', meaning: 'few' }, { char: '年', meaning: 'year' }],
  '住院': [{ char: '住', meaning: 'live' }, { char: '院', meaning: 'courtyard' }],
  '少数': [{ char: '少', meaning: 'few' }, { char: '数', meaning: 'number' }],
  '千克': [{ char: '千', meaning: 'thousand' }, { char: '克', meaning: 'gram' }],
  '住房': [{ char: '住', meaning: 'live' }, { char: '房', meaning: 'room' }],
  '中级': [{ char: '中', meaning: 'middle' }, { char: '级', meaning: 'level' }],
  '作业': [{ char: '作', meaning: 'make' }, { char: '业', meaning: 'business' }],
  '中小学': [{ char: '中', meaning: 'middle' }, { char: '小', meaning: 'small' }, { char: '学', meaning: 'study' }],
  '饺子': [{ char: '饺', meaning: 'dumpling' }, { char: '子', meaning: 'child' }],
  '中心': [{ char: '中', meaning: 'middle' }, { char: '心', meaning: 'heart' }],
  '作文': [{ char: '作', meaning: 'make' }, { char: '文', meaning: 'writing' }],
  '中年': [{ char: '中', meaning: 'middle' }, { char: '年', meaning: 'year' }],
  '作用': [{ char: '作', meaning: 'make' }, { char: '用', meaning: 'use' }],
  '站住': [{ char: '站', meaning: 'stand' }, { char: '住', meaning: 'live' }],
  '作家': [{ char: '作', meaning: 'make' }, { char: '家', meaning: 'home' }],
  '交朋友': [{ char: '交', meaning: 'hand over' }, { char: '朋', meaning: 'friend' }, { char: '友', meaning: 'friend' }],
  '快要': [{ char: '快', meaning: 'fast' }, { char: '要', meaning: 'want' }],
  '商量': [{ char: '商', meaning: 'merchant' }, { char: '量', meaning: 'measure' }],
  '交通': [{ char: '交', meaning: 'hand over' }, { char: '通', meaning: 'through' }],
  '快点儿': [{ char: '快', meaning: 'fast' }, { char: '点', meaning: 'point' }, { char: '儿', meaning: '(suffix)' }],
  '老是': [{ char: '老', meaning: 'old' }, { char: '是', meaning: 'be' }],
  '商人': [{ char: '商', meaning: 'merchant' }, { char: '人', meaning: 'person' }],
  '快乐': [{ char: '快', meaning: 'fast' }, { char: '乐', meaning: 'happy' }],
  '快餐': [{ char: '快', meaning: 'fast' }, { char: '餐', meaning: 'meal' }],
  '老朋友': [{ char: '老', meaning: 'old' }, { char: '朋', meaning: 'friend' }, { char: '友', meaning: 'friend' }],
  '报名': [{ char: '报', meaning: 'newspaper' }, { char: '名', meaning: 'name' }],
  '短信': [{ char: '短', meaning: 'short' }, { char: '信', meaning: 'trust' }],
  '老年': [{ char: '老', meaning: 'old' }, { char: '年', meaning: 'year' }],
  '报纸': [{ char: '报', meaning: 'newspaper' }, { char: '纸', meaning: 'paper' }],
  '太阳': [{ char: '太', meaning: 'too' }, { char: '阳', meaning: 'sun' }],
  '面前': [{ char: '面', meaning: 'face' }, { char: '前', meaning: 'front' }],
  '复习': [{ char: '复', meaning: 'repeat' }, { char: '习', meaning: 'practice' }],
  '太太': [{ char: '太', meaning: 'too' }, { char: '太', meaning: 'too' }],
  '数字': [{ char: '数', meaning: 'number' }, { char: '字', meaning: 'character' }],
  '起飞': [{ char: '起', meaning: 'rise' }, { char: '飞', meaning: 'fly' }],
  '早晨': [{ char: '早', meaning: 'early' }, { char: '晨', meaning: 'morning' }],
  '阴天': [{ char: '阴', meaning: 'overcast' }, { char: '天', meaning: 'sky' }],
  '角度': [{ char: '角', meaning: 'corner' }, { char: '度', meaning: 'degree' }],
  '早餐': [{ char: '早', meaning: 'early' }, { char: '餐', meaning: 'meal' }],
  '早就': [{ char: '早', meaning: 'early' }, { char: '就', meaning: 'then' }],
  '同事': [{ char: '同', meaning: 'same' }, { char: '事', meaning: 'matter' }],
  '校长': [{ char: '校', meaning: 'school' }, { char: '长', meaning: 'long' }],
  '成绩': [{ char: '成', meaning: 'finish' }, { char: '绩', meaning: 'achievement' }],
  '校园': [{ char: '校', meaning: 'school' }, { char: '园', meaning: 'garden' }],
  '它们': [{ char: '它', meaning: 'it' }, { char: '们', meaning: '(plural)' }],
  '目的': [{ char: '目', meaning: 'eye' }, { char: '的', meaning: '(possessive)' }],
  '最近': [{ char: '最', meaning: 'most' }, { char: '近', meaning: 'near' }],
  '外卖': [{ char: '外', meaning: 'outside' }, { char: '卖', meaning: 'sell' }],
  '外地': [{ char: '外', meaning: 'outside' }, { char: '地', meaning: 'ground' }],
  '加油': [{ char: '加', meaning: 'add' }, { char: '油', meaning: 'oil' }],
  '受到': [{ char: '受', meaning: 'receive' }, { char: '到', meaning: 'reach' }],
  '食物': [{ char: '食', meaning: 'food' }, { char: '物', meaning: 'thing' }],
  '健康': [{ char: '健', meaning: 'healthy' }, { char: '康', meaning: 'well' }],
  '上周': [{ char: '上', meaning: 'on' }, { char: '周', meaning: 'week' }],
  '过年': [{ char: '过', meaning: 'pass' }, { char: '年', meaning: 'year' }],
  '过来': [{ char: '过', meaning: 'pass' }, { char: '来', meaning: 'come' }],
  '过去': [{ char: '过', meaning: 'pass' }, { char: '去', meaning: 'go' }],
  '顺利': [{ char: '顺', meaning: 'smooth' }, { char: '利', meaning: 'sharp' }],
  '答应': [{ char: '答', meaning: 'answer' }, { char: '应', meaning: 'should' }],
  '听说': [{ char: '听', meaning: 'listen' }, { char: '说', meaning: 'speak' }],
  '道理': [{ char: '道', meaning: 'way' }, { char: '理', meaning: 'reason' }],
  '听讲': [{ char: '听', meaning: 'listen' }, { char: '讲', meaning: 'speak' }],
  '永远': [{ char: '永', meaning: 'eternal' }, { char: '远', meaning: 'far' }],
  '影响': [{ char: '影', meaning: 'shadow' }, { char: '响', meaning: 'loud' }],
  '车辆': [{ char: '车', meaning: 'vehicle' }, { char: '辆', meaning: '(MW:vehicle)' }],
  '影片': [{ char: '影', meaning: 'shadow' }, { char: '片', meaning: 'slice' }],
  '变成': [{ char: '变', meaning: 'change' }, { char: '成', meaning: 'finish' }],
  '热情': [{ char: '热', meaning: 'hot' }, { char: '情', meaning: 'feeling' }],
  '特点': [{ char: '特', meaning: 'special' }, { char: '点', meaning: 'point' }],
  '等于': [{ char: '等', meaning: 'wait' }, { char: '于', meaning: 'at' }],
  '结果': [{ char: '结', meaning: 'tie' }, { char: '果', meaning: 'fruit' }],
  '等到': [{ char: '等', meaning: 'wait' }, { char: '到', meaning: 'reach' }],
  '特别': [{ char: '特', meaning: 'special' }, { char: '别', meaning: 'don\'t' }],
  '样子': [{ char: '样', meaning: 'kind' }, { char: '子', meaning: 'child' }],
  '欢迎': [{ char: '欢', meaning: 'joy' }, { char: '迎', meaning: 'welcome' }],
  '空气': [{ char: '空', meaning: 'empty' }, { char: '气', meaning: 'air' }],
  '味道': [{ char: '味', meaning: 'flavor' }, { char: '道', meaning: 'way' }],
  '照片': [{ char: '照', meaning: 'shine' }, { char: '片', meaning: 'slice' }],
  '家庭': [{ char: '家', meaning: 'home' }, { char: '庭', meaning: 'court' }],
  '照顾': [{ char: '照', meaning: 'shine' }, { char: '顾', meaning: 'look after' }],
  '家长': [{ char: '家', meaning: 'home' }, { char: '长', meaning: 'long' }],
  '照相': [{ char: '照', meaning: 'shine' }, { char: '相', meaning: 'mutual' }],
  '假期': [{ char: '假', meaning: 'fake' }, { char: '期', meaning: 'period' }],
  '一生': [{ char: '一', meaning: 'one' }, { char: '生', meaning: 'life' }],
  '白色': [{ char: '白', meaning: 'white' }, { char: '色', meaning: 'color' }],
  '检查': [{ char: '检', meaning: 'inspect' }, { char: '查', meaning: 'check' }],
  '如果': [{ char: '如', meaning: 'like' }, { char: '果', meaning: 'fruit' }],
  '一定': [{ char: '一', meaning: 'one' }, { char: '定', meaning: 'settle' }],
  '明星': [{ char: '明', meaning: 'bright' }, { char: '星', meaning: 'star' }],
  '一直': [{ char: '一', meaning: 'one' }, { char: '直', meaning: 'straight' }],
  '一共': [{ char: '一', meaning: 'one' }, { char: '共', meaning: 'common' }],
  '公园': [{ char: '公', meaning: 'public' }, { char: '园', meaning: 'garden' }],
  '一点点': [{ char: '一', meaning: 'one' }, { char: '点', meaning: 'point' }, { char: '点', meaning: 'point' }],
  '开心': [{ char: '开', meaning: 'open' }, { char: '心', meaning: 'heart' }],
  '今后': [{ char: '今', meaning: 'today' }, { char: '后', meaning: 'after' }],
  '一般': [{ char: '一', meaning: 'one' }, { char: '般', meaning: 'sort' }],
  '一路平安': [{ char: '一', meaning: 'one' }, { char: '路', meaning: 'road' }, { char: '平', meaning: 'level' }, { char: '安', meaning: 'safe' }],
  '一路顺风': [{ char: '一', meaning: 'one' }, { char: '路', meaning: 'road' }, { char: '顺', meaning: 'smooth' }, { char: '风', meaning: 'wind' }],
  '公平': [{ char: '公', meaning: 'public' }, { char: '平', meaning: 'level' }],
  '开学': [{ char: '开', meaning: 'open' }, { char: '学', meaning: 'study' }],
  '公司': [{ char: '公', meaning: 'public' }, { char: '司', meaning: 'department' }],
  '取得': [{ char: '取', meaning: 'take' }, { char: '得', meaning: 'get' }],
  '公斤': [{ char: '公', meaning: 'public' }, { char: '斤', meaning: 'jin (half kg)' }],
  '一部分': [{ char: '一', meaning: 'one' }, { char: '部', meaning: 'part' }, { char: '分', meaning: 'minute' }],
  '公路': [{ char: '公', meaning: 'public' }, { char: '路', meaning: 'road' }],
  '开机': [{ char: '开', meaning: 'open' }, { char: '机', meaning: 'machine' }],
  '公里': [{ char: '公', meaning: 'public' }, { char: '里', meaning: 'inside' }],
  '入口': [{ char: '入', meaning: 'enter' }, { char: '口', meaning: 'mouth' }],
  '看法': [{ char: '看', meaning: 'see' }, { char: '法', meaning: 'law' }],
  '班长': [{ char: '班', meaning: 'class' }, { char: '长', meaning: 'long' }],
  '可能': [{ char: '可', meaning: 'can' }, { char: '能', meaning: 'can' }],
  '安静': [{ char: '安', meaning: 'safe' }, { char: '静', meaning: 'quiet' }],
  '可怕': [{ char: '可', meaning: 'can' }, { char: '怕', meaning: 'afraid' }],
  '安全': [{ char: '安', meaning: 'safe' }, { char: '全', meaning: 'all' }],
  '可爱': [{ char: '可', meaning: 'can' }, { char: '爱', meaning: 'love' }],
  '可是': [{ char: '可', meaning: 'can' }, { char: '是', meaning: 'be' }],
  '语言': [{ char: '语', meaning: 'language' }, { char: '言', meaning: 'speech' }],
  '可以': [{ char: '可', meaning: 'can' }, { char: '以', meaning: 'by' }],
  '留学生': [{ char: '留', meaning: 'stay' }, { char: '学', meaning: 'study' }, { char: '生', meaning: 'life' }],
  '得出': [{ char: '得', meaning: 'get' }, { char: '出', meaning: 'out' }],
  '冬天': [{ char: '冬', meaning: 'winter' }, { char: '天', meaning: 'sky' }],
  '问题': [{ char: '问', meaning: 'ask' }, { char: '题', meaning: 'topic' }],
  '难听': [{ char: '难', meaning: 'hard' }, { char: '听', meaning: 'listen' }],
  '问路': [{ char: '问', meaning: 'ask' }, { char: '路', meaning: 'road' }],
  '难受': [{ char: '难', meaning: 'hard' }, { char: '受', meaning: 'receive' }],
  '计算机': [{ char: '计', meaning: 'count' }, { char: '算', meaning: 'calculate' }, { char: '机', meaning: 'machine' }],
  '难过': [{ char: '难', meaning: 'hard' }, { char: '过', meaning: 'pass' }],
  '体育': [{ char: '体', meaning: 'body' }, { char: '育', meaning: 'educate' }],
  '难看': [{ char: '难', meaning: 'hard' }, { char: '看', meaning: 'see' }],
  '节目': [{ char: '节', meaning: 'festival' }, { char: '目', meaning: 'eye' }],
  '难题': [{ char: '难', meaning: 'hard' }, { char: '题', meaning: 'topic' }],
  '计划': [{ char: '计', meaning: 'count' }, { char: '划', meaning: 'plan' }],
  '日子': [{ char: '日', meaning: 'day' }, { char: '子', meaning: 'child' }],
  '日报': [{ char: '日', meaning: 'day' }, { char: '报', meaning: 'newspaper' }],
  '帮助': [{ char: '帮', meaning: 'help' }, { char: '助', meaning: 'aid' }],
  '实在': [{ char: '实', meaning: 'real' }, { char: '在', meaning: 'at' }],
  '实习': [{ char: '实', meaning: 'real' }, { char: '习', meaning: 'practice' }],
  '实现': [{ char: '实', meaning: 'real' }, { char: '现', meaning: 'appear' }],
  '长大': [{ char: '长', meaning: 'long' }, { char: '大', meaning: 'big' }],
  '实际': [{ char: '实', meaning: 'real' }, { char: '际', meaning: 'border' }],
  '要求': [{ char: '要', meaning: 'want' }, { char: '求', meaning: 'beg' }],
  '酒店': [{ char: '酒', meaning: 'alcohol' }, { char: '店', meaning: 'shop' }],
  '午睡': [{ char: '午', meaning: 'noon' }, { char: '睡', meaning: 'sleep' }],
  '心情': [{ char: '心', meaning: 'heart' }, { char: '情', meaning: 'feeling' }],
  '午餐': [{ char: '午', meaning: 'noon' }, { char: '餐', meaning: 'meal' }],
  '花园': [{ char: '花', meaning: 'flower' }, { char: '园', meaning: 'garden' }],
  '晚餐': [{ char: '晚', meaning: 'late' }, { char: '餐', meaning: 'meal' }],
  '友好': [{ char: '友', meaning: 'friend' }, { char: '好', meaning: 'good' }],
  '晚安': [{ char: '晚', meaning: 'late' }, { char: '安', meaning: 'safe' }],
  '姓名': [{ char: '姓', meaning: 'surname (is)' }, { char: '名', meaning: 'name' }],
  '舒服': [{ char: '舒', meaning: 'comfortable' }, { char: '服', meaning: 'clothing' }],
  '进行': [{ char: '进', meaning: 'enter' }, { char: '行', meaning: 'go' }],
  '进入': [{ char: '进', meaning: 'enter' }, { char: '入', meaning: 'enter' }],
  '满意': [{ char: '满', meaning: 'full' }, { char: '意', meaning: 'meaning' }],
  '游客': [{ char: '游', meaning: 'swim' }, { char: '客', meaning: 'guest' }],
  '态度': [{ char: '态', meaning: 'state' }, { char: '度', meaning: 'degree' }],
  '流利': [{ char: '流', meaning: 'flow' }, { char: '利', meaning: 'sharp' }],
  '生活': [{ char: '生', meaning: 'life' }, { char: '活', meaning: 'live' }],
  '生词': [{ char: '生', meaning: 'life' }, { char: '词', meaning: 'word' }],
  '流行': [{ char: '流', meaning: 'flow' }, { char: '行', meaning: 'go' }],
  '秋天': [{ char: '秋', meaning: 'autumn' }, { char: '天', meaning: 'sky' }],
  '十分': [{ char: '十', meaning: 'ten' }, { char: '分', meaning: 'minute' }],
  '打印': [{ char: '打', meaning: 'do' }, { char: '印', meaning: 'print' }],
  '故事': [{ char: '故', meaning: 'old' }, { char: '事', meaning: 'matter' }],
  '打工': [{ char: '打', meaning: 'do' }, { char: '工', meaning: 'work' }],
  '故意': [{ char: '故', meaning: 'old' }, { char: '意', meaning: 'meaning' }],
  '打算': [{ char: '打', meaning: 'do' }, { char: '算', meaning: 'calculate' }],
  '前年': [{ char: '前', meaning: 'front' }, { char: '年', meaning: 'year' }],
  '找出': [{ char: '找', meaning: 'find' }, { char: '出', meaning: 'out' }],
  '人们': [{ char: '人', meaning: 'person' }, { char: '们', meaning: '(plural)' }],
  '半夜': [{ char: '半', meaning: 'half' }, { char: '夜', meaning: 'night' }],
  '人数': [{ char: '人', meaning: 'person' }, { char: '数', meaning: 'number' }],
  '人口': [{ char: '人', meaning: 'person' }, { char: '口', meaning: 'mouth' }],
  '常见': [{ char: '常', meaning: 'often' }, { char: '见', meaning: 'see' }],
  '走过': [{ char: '走', meaning: 'walk' }, { char: '过', meaning: 'pass' }],
  '这么': [{ char: '这', meaning: 'this' }, { char: '么', meaning: '(particle)' }],
  '高级': [{ char: '高', meaning: 'tall' }, { char: '级', meaning: 'level' }],
  '体育场': [{ char: '体', meaning: 'body' }, { char: '育', meaning: 'educate' }, { char: '场', meaning: 'field' }],
  '怎么办': [{ char: '怎', meaning: 'how' }, { char: '么', meaning: '(particle)' }, { char: '办', meaning: 'handle' }],
  '全身': [{ char: '全', meaning: 'all' }, { char: '身', meaning: 'body' }],
  '刚才': [{ char: '刚', meaning: 'just' }, { char: '才', meaning: 'only then' }],
  '怎样': [{ char: '怎', meaning: 'how' }, { char: '样', meaning: 'kind' }],
  '银行': [{ char: '银', meaning: 'silver' }, { char: '行', meaning: 'go' }],
  '出门': [{ char: '出', meaning: 'out' }, { char: '门', meaning: 'door' }],
  '感到': [{ char: '感', meaning: 'feel' }, { char: '到', meaning: 'reach' }],
  '西餐': [{ char: '西', meaning: 'west' }, { char: '餐', meaning: 'meal' }],
  '大部分': [{ char: '大', meaning: 'big' }, { char: '部', meaning: 'part' }, { char: '分', meaning: 'minute' }],
  '春节': [{ char: '春', meaning: 'spring' }, { char: '节', meaning: 'festival' }],
  '接下来': [{ char: '接', meaning: 'receive' }, { char: '下', meaning: 'off' }, { char: '来', meaning: 'come' }],
  '好事': [{ char: '好', meaning: 'good' }, { char: '事', meaning: 'matter' }],
  '碰见': [{ char: '碰', meaning: 'bump' }, { char: '见', meaning: 'see' }],
  '中餐': [{ char: '中', meaning: 'middle' }, { char: '餐', meaning: 'meal' }],
  '例如': [{ char: '例', meaning: 'example' }, { char: '如', meaning: 'like' }],
  '英文': [{ char: '英', meaning: 'brave' }, { char: '文', meaning: 'writing' }],
  '笑话': [{ char: '笑', meaning: 'laugh' }, { char: '话', meaning: 'speech' }],
  '公共汽车': [{ char: '公', meaning: 'public' }, { char: '共', meaning: 'common' }, { char: '汽', meaning: 'steam' }, { char: '车', meaning: 'vehicle' }],
  '心里': [{ char: '心', meaning: 'heart' }, { char: '里', meaning: 'inside' }],
  '晚报': [{ char: '晚', meaning: 'late' }, { char: '报', meaning: 'newspaper' }],
  '地铁': [{ char: '地', meaning: 'ground' }, { char: '铁', meaning: 'iron' }],
  '多久': [{ char: '多', meaning: 'many' }, { char: '久', meaning: 'long (time)' }],
  '全部': [{ char: '全', meaning: 'all' }, { char: '部', meaning: 'part' }],
  '同时': [{ char: '同', meaning: 'same' }, { char: '时', meaning: 'time' }],
  '那会儿': [{ char: '那', meaning: 'that' }, { char: '会', meaning: 'can' }, { char: '儿', meaning: '(suffix)' }],
  '报道': [{ char: '报', meaning: 'newspaper' }, { char: '道', meaning: 'way' }],
  '世界杯': [{ char: '世', meaning: 'world' }, { char: '界', meaning: 'boundary' }, { char: '杯', meaning: 'cup' }],
  '城市': [{ char: '城', meaning: 'city' }, { char: '市', meaning: 'city' }],
  '金牌': [{ char: '金', meaning: 'gold' }, { char: '牌', meaning: 'card' }],
  '优势': [{ char: '优', meaning: 'excellent' }, { char: '势', meaning: 'trend' }],
  '完善': [{ char: '完', meaning: 'finish' }, { char: '善', meaning: 'kind' }],
  '古代': [{ char: '古', meaning: 'ancient' }, { char: '代', meaning: 'substitute' }],
  '不仅': [{ char: '不', meaning: 'not' }, { char: '仅', meaning: 'only' }],
  '仍然': [{ char: '仍', meaning: 'still' }, { char: '然', meaning: 'so' }],
  '老太太': [{ char: '老', meaning: 'old' }, { char: '太', meaning: 'too' }, { char: '太', meaning: 'too' }],
  '价钱': [{ char: '价', meaning: 'price' }, { char: '钱', meaning: 'money' }],
  '增长': [{ char: '增', meaning: 'increase' }, { char: '长', meaning: 'long' }],
  '经历': [{ char: '经', meaning: 'pass' }, { char: '历', meaning: 'experience' }],
  '总是': [{ char: '总', meaning: 'always' }, { char: '是', meaning: 'be' }],
  '事实上': [{ char: '事', meaning: 'matter' }, { char: '实', meaning: 'real' }, { char: '上', meaning: 'on' }],
  '团体': [{ char: '团', meaning: 'group' }, { char: '体', meaning: 'body' }],
  '衬衣': [{ char: '衬', meaning: 'lining' }, { char: '衣', meaning: 'clothes' }],
  '志愿者': [{ char: '志', meaning: 'aspire' }, { char: '愿', meaning: 'wish' }, { char: '者', meaning: '-er (suffix)' }],
  '美丽': [{ char: '美', meaning: 'beautiful' }, { char: '丽', meaning: 'beautiful' }],
  '银牌': [{ char: '银', meaning: 'silver' }, { char: '牌', meaning: 'card' }],
  '电视台': [{ char: '电', meaning: 'electric' }, { char: '视', meaning: 'view' }, { char: '台', meaning: 'platform' }],
  '开放': [{ char: '开', meaning: 'open' }, { char: '放', meaning: 'put' }],
  '游泳': [{ char: '游', meaning: 'swim' }, { char: '泳', meaning: 'swim' }],
  '形式': [{ char: '形', meaning: 'shape' }, { char: '式', meaning: 'style' }],
  '抓住': [{ char: '抓', meaning: 'grab' }, { char: '住', meaning: 'live' }],
  '管理': [{ char: '管', meaning: 'manage' }, { char: '理', meaning: 'reason' }],
  '认得': [{ char: '认', meaning: 'recognize' }, { char: '得', meaning: 'get' }],
  '搬家': [{ char: '搬', meaning: 'move' }, { char: '家', meaning: 'home' }],
  '缺少': [{ char: '缺', meaning: 'lack' }, { char: '少', meaning: 'few' }],
  '值得': [{ char: '值', meaning: 'worth' }, { char: '得', meaning: 'get' }],
  '各自': [{ char: '各', meaning: 'each' }, { char: '自', meaning: 'self' }],
  '推广': [{ char: '推', meaning: 'push' }, { char: '广', meaning: 'wide' }],
  '赶紧': [{ char: '赶', meaning: 'hurry' }, { char: '紧', meaning: 'urgent' }],
  '创作': [{ char: '创', meaning: 'create' }, { char: '作', meaning: 'make' }],
  '领先': [{ char: '领', meaning: 'receive' }, { char: '先', meaning: 'first' }],
  '进展': [{ char: '进', meaning: 'enter' }, { char: '展', meaning: 'unfold' }],
  '整整': [{ char: '整', meaning: 'whole' }, { char: '整', meaning: 'whole' }],
  '时刻': [{ char: '时', meaning: 'time' }, { char: '刻', meaning: 'quarter (hour)' }],
  '开始': [{ char: '开', meaning: 'open' }, { char: '始', meaning: 'begin' }],
  '整个': [{ char: '整', meaning: 'whole' }, { char: '个', meaning: '(MW)' }],
  '体验': [{ char: '体', meaning: 'body' }, { char: '验', meaning: 'test' }],
  '力量': [{ char: '力', meaning: 'force' }, { char: '量', meaning: 'measure' }],
  '普及': [{ char: '普', meaning: 'common' }, { char: '及', meaning: 'reach' }],
  '仅仅': [{ char: '仅', meaning: 'only' }, { char: '仅', meaning: 'only' }],
  '父亲': [{ char: '父', meaning: 'father' }, { char: '亲', meaning: 'close' }],
  '前面': [{ char: '前', meaning: 'front' }, { char: '面', meaning: 'face' }],
  '建设': [{ char: '建', meaning: 'build' }, { char: '设', meaning: 'set up' }],
  '强烈': [{ char: '强', meaning: 'strong' }, { char: '烈', meaning: 'intense' }],
  '美好': [{ char: '美', meaning: 'beautiful' }, { char: '好', meaning: 'good' }],
  '各地': [{ char: '各', meaning: 'each' }, { char: '地', meaning: 'ground' }],
  '光明': [{ char: '光', meaning: 'light' }, { char: '明', meaning: 'bright' }],
  '坚强': [{ char: '坚', meaning: 'firm' }, { char: '强', meaning: 'strong' }],
  '试验': [{ char: '试', meaning: 'try' }, { char: '验', meaning: 'test' }],
  '演唱会': [{ char: '演', meaning: 'perform' }, { char: '唱', meaning: 'sing' }, { char: '会', meaning: 'can' }],
  '歌手': [{ char: '歌', meaning: 'song' }, { char: '手', meaning: 'hand' }],
  '演唱': [{ char: '演', meaning: 'perform' }, { char: '唱', meaning: 'sing' }],
  '满足': [{ char: '满', meaning: 'full' }, { char: '足', meaning: 'foot' }],
  '歌声': [{ char: '歌', meaning: 'song' }, { char: '声', meaning: 'sound' }],
  '演出': [{ char: '演', meaning: 'perform' }, { char: '出', meaning: 'out' }],
  '歌迷': [{ char: '歌', meaning: 'song' }, { char: '迷', meaning: 'fan' }],
  '演员': [{ char: '演', meaning: 'perform' }, { char: '员', meaning: 'member' }],
  '比例': [{ char: '比', meaning: 'than' }, { char: '例', meaning: 'example' }],
  '媒体': [{ char: '媒', meaning: 'media' }, { char: '体', meaning: 'body' }],
  '比较': [{ char: '比', meaning: 'than' }, { char: '较', meaning: 'comparatively' }],
  '气候': [{ char: '气', meaning: 'air' }, { char: '候', meaning: 'time' }],
  '比赛': [{ char: '比', meaning: 'than' }, { char: '赛', meaning: 'race' }],
  '旅行社': [{ char: '旅', meaning: 'travel' }, { char: '行', meaning: 'go' }, { char: '社', meaning: 'society' }],
  '结合': [{ char: '结', meaning: 'tie' }, { char: '合', meaning: 'close' }],
  '制度': [{ char: '制', meaning: 'make' }, { char: '度', meaning: 'degree' }],
  '旅馆': [{ char: '旅', meaning: 'travel' }, { char: '馆', meaning: 'hall' }],
  '结婚': [{ char: '结', meaning: 'tie' }, { char: '婚', meaning: 'marry' }],
  '制造': [{ char: '制', meaning: 'make' }, { char: '造', meaning: 'make' }],
  '果汁': [{ char: '果', meaning: 'fruit' }, { char: '汁', meaning: 'juice' }],
  '票价': [{ char: '票', meaning: 'ticket' }, { char: '价', meaning: 'price' }],
  '果然': [{ char: '果', meaning: 'fruit' }, { char: '然', meaning: 'so' }],
  '结束': [{ char: '结', meaning: 'tie' }, { char: '束', meaning: 'bunch (measure)' }],
  '制作': [{ char: '制', meaning: 'make' }, { char: '作', meaning: 'make' }],
  '结实': [{ char: '结', meaning: 'tie' }, { char: '实', meaning: 'real' }],
  '制定': [{ char: '制', meaning: 'make' }, { char: '定', meaning: 'settle' }],
  '持续': [{ char: '持', meaning: 'hold' }, { char: '续', meaning: 'continue' }],
  '身份证': [{ char: '身', meaning: 'body' }, { char: '份', meaning: 'portion' }, { char: '证', meaning: 'certificate' }],
  '开展': [{ char: '开', meaning: 'open' }, { char: '展', meaning: 'unfold' }],
  '中部': [{ char: '中', meaning: 'middle' }, { char: '部', meaning: 'part' }],
  '开发': [{ char: '开', meaning: 'open' }, { char: '发', meaning: 'send' }],
  '中华民族': [{ char: '中', meaning: 'middle' }, { char: '华', meaning: 'splendid' }, { char: '民', meaning: 'people' }, { char: '族', meaning: 'clan' }],
  '世纪': [{ char: '世', meaning: 'world' }, { char: '纪', meaning: 'record' }],
  '路线': [{ char: '路', meaning: 'road' }, { char: '线', meaning: 'line' }],
  '破坏': [{ char: '破', meaning: 'broken' }, { char: '坏', meaning: 'bad' }],
  '首都': [{ char: '首', meaning: 'head' }, { char: '都', meaning: 'all' }],
  '连忙': [{ char: '连', meaning: 'even' }, { char: '忙', meaning: 'busy' }],
  '首先': [{ char: '首', meaning: 'head' }, { char: '先', meaning: 'first' }],
  '连续剧': [{ char: '连', meaning: 'even' }, { char: '续', meaning: 'continue' }, { char: '剧', meaning: 'drama' }],
  '专门': [{ char: '专', meaning: 'special' }, { char: '门', meaning: 'door' }],
  '专题': [{ char: '专', meaning: 'special' }, { char: '题', meaning: 'topic' }],
  '连续': [{ char: '连', meaning: 'even' }, { char: '续', meaning: 'continue' }],
  '专业': [{ char: '专', meaning: 'special' }, { char: '业', meaning: 'business' }],
  '亲人': [{ char: '亲', meaning: 'close' }, { char: '人', meaning: 'person' }],
  '年代': [{ char: '年', meaning: 'year' }, { char: '代', meaning: 'substitute' }],
  '专家': [{ char: '专', meaning: 'special' }, { char: '家', meaning: 'home' }],
  '亲自': [{ char: '亲', meaning: 'close' }, { char: '自', meaning: 'self' }],
  '年纪': [{ char: '年', meaning: 'year' }, { char: '纪', meaning: 'record' }],
  '亲切': [{ char: '亲', meaning: 'close' }, { char: '切', meaning: 'cut' }],
  '年底': [{ char: '年', meaning: 'year' }, { char: '底', meaning: 'bottom' }],
  '年初': [{ char: '年', meaning: 'year' }, { char: '初', meaning: 'beginning' }],
  '合格': [{ char: '合', meaning: 'close' }, { char: '格', meaning: 'grid' }],
  '时代': [{ char: '时', meaning: 'time' }, { char: '代', meaning: 'substitute' }],
  '合作': [{ char: '合', meaning: 'close' }, { char: '作', meaning: 'make' }],
  '空儿': [{ char: '空', meaning: 'empty' }, { char: '儿', meaning: '(suffix)' }],
  '适应': [{ char: '适', meaning: 'suitable' }, { char: '应', meaning: 'should' }],
  '先进': [{ char: '先', meaning: 'first' }, { char: '进', meaning: 'enter' }],
  '合理': [{ char: '合', meaning: 'close' }, { char: '理', meaning: 'reason' }],
  '合法': [{ char: '合', meaning: 'close' }, { char: '法', meaning: 'law' }],
  '空调': [{ char: '空', meaning: 'empty' }, { char: '调', meaning: 'transfer' }],
  '适合': [{ char: '适', meaning: 'suitable' }, { char: '合', meaning: 'close' }],
  '效果': [{ char: '效', meaning: 'effect' }, { char: '果', meaning: 'fruit' }],
  '受伤': [{ char: '受', meaning: 'receive' }, { char: '伤', meaning: 'hurt' }],
  '具体': [{ char: '具', meaning: 'tool' }, { char: '体', meaning: 'body' }],
  '取消': [{ char: '取', meaning: 'take' }, { char: '消', meaning: 'vanish' }],
  '适用': [{ char: '适', meaning: 'suitable' }, { char: '用', meaning: 'use' }],
  '具有': [{ char: '具', meaning: 'tool' }, { char: '有', meaning: 'have' }],
  '改造': [{ char: '改', meaning: 'change' }, { char: '造', meaning: 'make' }],
  '克服': [{ char: '克', meaning: 'gram' }, { char: '服', meaning: 'clothing' }],
  '改进': [{ char: '改', meaning: 'change' }, { char: '进', meaning: 'enter' }],
  '沙子': [{ char: '沙', meaning: 'sand' }, { char: '子', meaning: 'child' }],
  '浪费': [{ char: '浪', meaning: 'wave' }, { char: '费', meaning: 'fee' }],
  '去世': [{ char: '去', meaning: 'go' }, { char: '世', meaning: 'world' }],
  '沙发': [{ char: '沙', meaning: 'sand' }, { char: '发', meaning: 'send' }],
  '下去': [{ char: '下', meaning: 'off' }, { char: '去', meaning: 'go' }],
  '下来': [{ char: '下', meaning: 'off' }, { char: '来', meaning: 'come' }],
  '所长': [{ char: '所', meaning: 'place (measure)' }, { char: '长', meaning: 'long' }],
  '下面': [{ char: '下', meaning: 'off' }, { char: '面', meaning: 'face' }],
  '伤心': [{ char: '伤', meaning: 'hurt' }, { char: '心', meaning: 'heart' }],
  '场合': [{ char: '场', meaning: 'field' }, { char: '合', meaning: 'close' }],
  '被子': [{ char: '被', meaning: 'by' }, { char: '子', meaning: 'child' }],
  '场所': [{ char: '场', meaning: 'field' }, { char: '所', meaning: 'place (measure)' }],
  '看上去': [{ char: '看', meaning: 'see' }, { char: '上', meaning: 'on' }, { char: '去', meaning: 'go' }],
  '咖啡': [{ char: '咖', meaning: 'coffee' }, { char: '啡', meaning: 'coffee' }],
  '营养': [{ char: '营', meaning: 'camp' }, { char: '养', meaning: 'raise' }],
  '看起来': [{ char: '看', meaning: 'see' }, { char: '起', meaning: 'rise' }, { char: '来', meaning: 'come' }],
  '员工': [{ char: '员', meaning: 'member' }, { char: '工', meaning: 'work' }],
  '快速': [{ char: '快', meaning: 'fast' }, { char: '速', meaning: 'speed' }],
  '体现': [{ char: '体', meaning: 'body' }, { char: '现', meaning: 'appear' }],
  '按照': [{ char: '按', meaning: 'press' }, { char: '照', meaning: 'shine' }],
  '显然': [{ char: '显', meaning: 'show' }, { char: '然', meaning: 'so' }],
  '显示': [{ char: '显', meaning: 'show' }, { char: '示', meaning: 'show' }],
  '显得': [{ char: '显', meaning: 'show' }, { char: '得', meaning: 'get' }],
  '成员': [{ char: '成', meaning: 'finish' }, { char: '员', meaning: 'member' }],
  '过程': [{ char: '过', meaning: 'pass' }, { char: '程', meaning: 'process' }],
  '成长': [{ char: '成', meaning: 'finish' }, { char: '长', meaning: 'long' }],
  '动力': [{ char: '动', meaning: 'move' }, { char: '力', meaning: 'force' }],
  '卫生间': [{ char: '卫', meaning: 'guard' }, { char: '生', meaning: 'life' }, { char: '间', meaning: 'between' }],
  '成熟': [{ char: '成', meaning: 'finish' }, { char: '熟', meaning: 'cooked' }],
  '成功': [{ char: '成', meaning: 'finish' }, { char: '功', meaning: 'merit' }],
  '办理': [{ char: '办', meaning: 'handle' }, { char: '理', meaning: 'reason' }],
  '成果': [{ char: '成', meaning: 'finish' }, { char: '果', meaning: 'fruit' }],
  '动人': [{ char: '动', meaning: 'move' }, { char: '人', meaning: 'person' }],
  '成立': [{ char: '成', meaning: 'finish' }, { char: '立', meaning: 'stand' }],
  '计算': [{ char: '计', meaning: 'count' }, { char: '算', meaning: 'calculate' }],
  '成就': [{ char: '成', meaning: 'finish' }, { char: '就', meaning: 'then' }],
  '卫生': [{ char: '卫', meaning: 'guard' }, { char: '生', meaning: 'life' }],
  '直到': [{ char: '直', meaning: 'straight' }, { char: '到', meaning: 'reach' }],
  '突出': [{ char: '突', meaning: 'sudden' }, { char: '出', meaning: 'out' }],
  '突然': [{ char: '突', meaning: 'sudden' }, { char: '然', meaning: 'so' }],
  '直播': [{ char: '直', meaning: 'straight' }, { char: '播', meaning: 'broadcast' }],
  '定期': [{ char: '定', meaning: 'settle' }, { char: '期', meaning: 'period' }],
  '运输': [{ char: '运', meaning: 'transport' }, { char: '输', meaning: 'lose' }],
  '欢乐': [{ char: '欢', meaning: 'joy' }, { char: '乐', meaning: 'happy' }],
  '充满': [{ char: '充', meaning: 'fill' }, { char: '满', meaning: 'full' }],
  '否认': [{ char: '否', meaning: 'deny' }, { char: '认', meaning: 'recognize' }],
  '幸福': [{ char: '幸', meaning: 'fortune' }, { char: '福', meaning: 'blessing' }],
  '近期': [{ char: '近', meaning: 'near' }, { char: '期', meaning: 'period' }],
  '否定': [{ char: '否', meaning: 'deny' }, { char: '定', meaning: 'settle' }],
  '幸运': [{ char: '幸', meaning: 'fortune' }, { char: '运', meaning: 'transport' }],
  '落后': [{ char: '落', meaning: 'fall' }, { char: '后', meaning: 'after' }],
  '修改': [{ char: '修', meaning: 'repair' }, { char: '改', meaning: 'change' }],
  '散步': [{ char: '散', meaning: 'scatter' }, { char: '步', meaning: 'step' }],
  '注意': [{ char: '注', meaning: 'pour' }, { char: '意', meaning: 'meaning' }],
  '眼前': [{ char: '眼', meaning: 'eye' }, { char: '前', meaning: 'front' }],
  '告别': [{ char: '告', meaning: 'tell' }, { char: '别', meaning: 'don\'t' }],
  '工业': [{ char: '工', meaning: 'work' }, { char: '业', meaning: 'business' }],
  '带领': [{ char: '带', meaning: 'bring' }, { char: '领', meaning: 'receive' }],
  '工具': [{ char: '工', meaning: 'work' }, { char: '具', meaning: 'tool' }],
  '声明': [{ char: '声', meaning: 'sound' }, { char: '明', meaning: 'bright' }],
  '工资': [{ char: '工', meaning: 'work' }, { char: '资', meaning: 'resource' }],
  '提问': [{ char: '提', meaning: 'raise' }, { char: '问', meaning: 'ask' }],
  '班级': [{ char: '班', meaning: 'class' }, { char: '级', meaning: 'level' }],
  '工夫': [{ char: '工', meaning: 'work' }, { char: '夫', meaning: 'husband' }],
  '带动': [{ char: '带', meaning: 'bring' }, { char: '动', meaning: 'move' }],
  '工程师': [{ char: '工', meaning: 'work' }, { char: '程', meaning: 'process' }, { char: '师', meaning: 'teacher' }],
  '华人': [{ char: '华', meaning: 'splendid' }, { char: '人', meaning: 'person' }],
  '工厂': [{ char: '工', meaning: 'work' }, { char: '厂', meaning: 'factory' }],
  '提前': [{ char: '提', meaning: 'raise' }, { char: '前', meaning: 'front' }],
  '早已': [{ char: '早', meaning: 'early' }, { char: '已', meaning: 'already' }],
  '互相': [{ char: '互', meaning: 'mutual' }, { char: '相', meaning: 'mutual' }],
  '自身': [{ char: '自', meaning: 'self' }, { char: '身', meaning: 'body' }],
  '离婚': [{ char: '离', meaning: 'from' }, { char: '婚', meaning: 'marry' }],
  '互联网': [{ char: '互', meaning: 'mutual' }, { char: '联', meaning: 'connect' }, { char: '网', meaning: 'network' }],
  '自动': [{ char: '自', meaning: 'self' }, { char: '动', meaning: 'move' }],
  '跑步': [{ char: '跑', meaning: 'run' }, { char: '步', meaning: 'step' }],
  '自然': [{ char: '自', meaning: 'self' }, { char: '然', meaning: 'so' }],
  '到底': [{ char: '到', meaning: 'reach' }, { char: '底', meaning: 'bottom' }],
  '完整': [{ char: '完', meaning: 'finish' }, { char: '整', meaning: 'whole' }],
  '自主': [{ char: '自', meaning: 'self' }, { char: '主', meaning: 'main' }],
  '数量': [{ char: '数', meaning: 'number' }, { char: '量', meaning: 'measure' }],
  '自觉': [{ char: '自', meaning: 'self' }, { char: '觉', meaning: 'feel' }],
  '自从': [{ char: '自', meaning: 'self' }, { char: '从', meaning: 'from' }],
  '到达': [{ char: '到', meaning: 'reach' }, { char: '达', meaning: 'reach' }],
  '以来': [{ char: '以', meaning: 'by' }, { char: '来', meaning: 'come' }],
  '分组': [{ char: '分', meaning: 'minute' }, { char: '组', meaning: 'group' }],
  '做客': [{ char: '做', meaning: 'do' }, { char: '客', meaning: 'guest' }],
  '因此': [{ char: '因', meaning: 'because' }, { char: '此', meaning: 'this' }],
  '分别': [{ char: '分', meaning: 'minute' }, { char: '别', meaning: 'don\'t' }],
  '印象': [{ char: '印', meaning: 'print' }, { char: '象', meaning: 'image' }],
  '分配': [{ char: '分', meaning: 'minute' }, { char: '配', meaning: 'match' }],
  '配合': [{ char: '配', meaning: 'match' }, { char: '合', meaning: 'close' }],
  '接近': [{ char: '接', meaning: 'receive' }, { char: '近', meaning: 'near' }],
  '市场': [{ char: '市', meaning: 'city' }, { char: '场', meaning: 'field' }],
  '接待': [{ char: '接', meaning: 'receive' }, { char: '待', meaning: 'wait' }],
  '排名': [{ char: '排', meaning: 'row' }, { char: '名', meaning: 'name' }],
  '头脑': [{ char: '头', meaning: 'head' }, { char: '脑', meaning: 'brain' }],
  '握手': [{ char: '握', meaning: 'grip' }, { char: '手', meaning: 'hand' }],
  '采用': [{ char: '采', meaning: 'pick' }, { char: '用', meaning: 'use' }],
  '游戏': [{ char: '游', meaning: 'swim' }, { char: '戏', meaning: 'play' }],
  '停止': [{ char: '停', meaning: 'stop' }, { char: '止', meaning: 'stop' }],
  '采取': [{ char: '采', meaning: 'pick' }, { char: '取', meaning: 'take' }],
  '曾经': [{ char: '曾', meaning: 'once' }, { char: '经', meaning: 'pass' }],
  '选手': [{ char: '选', meaning: 'choose' }, { char: '手', meaning: 'hand' }],
  '形象': [{ char: '形', meaning: 'shape' }, { char: '象', meaning: 'image' }],
  '种子': [{ char: '种', meaning: 'kind' }, { char: '子', meaning: 'child' }],
  '处理': [{ char: '处', meaning: 'handle' }, { char: '理', meaning: 'reason' }],
  '形状': [{ char: '形', meaning: 'shape' }, { char: '状', meaning: 'state' }],
  '相关': [{ char: '相', meaning: 'mutual' }, { char: '关', meaning: 'close' }],
  '凉水': [{ char: '凉', meaning: 'cool' }, { char: '水', meaning: 'water' }],
  '相当': [{ char: '相', meaning: 'mutual' }, { char: '当', meaning: 'when' }],
  '解决': [{ char: '解', meaning: 'untie' }, { char: '决', meaning: 'decide' }],
  '相比': [{ char: '相', meaning: 'mutual' }, { char: '比', meaning: 'than' }],
  '绝对': [{ char: '绝', meaning: 'absolute' }, { char: '对', meaning: 'right' }],
  '玩具': [{ char: '玩', meaning: 'play' }, { char: '具', meaning: 'tool' }],
  '相似': [{ char: '相', meaning: 'mutual' }, { char: '似', meaning: 'resemble' }],
  '解开': [{ char: '解', meaning: 'untie' }, { char: '开', meaning: 'open' }],
  '相互': [{ char: '相', meaning: 'mutual' }, { char: '互', meaning: 'mutual' }],
  '周围': [{ char: '周', meaning: 'week' }, { char: '围', meaning: 'surround' }],
  '石油': [{ char: '石', meaning: 'stone' }, { char: '油', meaning: 'oil' }],
  '家乡': [{ char: '家', meaning: 'home' }, { char: '乡', meaning: 'village' }],
  '表现': [{ char: '表', meaning: 'watch' }, { char: '现', meaning: 'appear' }],
  '石头': [{ char: '石', meaning: 'stone' }, { char: '头', meaning: 'head' }],
  '家具': [{ char: '家', meaning: 'home' }, { char: '具', meaning: 'tool' }],
  '表演': [{ char: '表', meaning: 'watch' }, { char: '演', meaning: 'perform' }],
  '家属': [{ char: '家', meaning: 'home' }, { char: '属', meaning: 'born in year of' }],
  '表明': [{ char: '表', meaning: 'watch' }, { char: '明', meaning: 'bright' }],
  '支持': [{ char: '支', meaning: 'support' }, { char: '持', meaning: 'hold' }],
  '表面': [{ char: '表', meaning: 'watch' }, { char: '面', meaning: 'face' }],
  '子女': [{ char: '子', meaning: 'child' }, { char: '女', meaning: 'female' }],
  '支付': [{ char: '支', meaning: 'support' }, { char: '付', meaning: 'pay' }],
  '表格': [{ char: '表', meaning: 'watch' }, { char: '格', meaning: 'grid' }],
  '关注': [{ char: '关', meaning: 'close' }, { char: '注', meaning: 'pour' }],
  '证明': [{ char: '证', meaning: 'certificate' }, { char: '明', meaning: 'bright' }],
  '表达': [{ char: '表', meaning: 'watch' }, { char: '达', meaning: 'reach' }],
  '证件': [{ char: '证', meaning: 'certificate' }, { char: '件', meaning: 'item' }],
  '关系': [{ char: '关', meaning: 'close' }, { char: '系', meaning: 'department' }],
  '证据': [{ char: '证', meaning: 'certificate' }, { char: '据', meaning: 'according to' }],
  '西部': [{ char: '西', meaning: 'west' }, { char: '部', meaning: 'part' }],
  '录音': [{ char: '录', meaning: 'record' }, { char: '音', meaning: 'sound' }],
  '输入': [{ char: '输', meaning: 'lose' }, { char: '入', meaning: 'enter' }],
  '剧场': [{ char: '剧', meaning: 'drama' }, { char: '场', meaning: 'field' }],
  '可乐': [{ char: '可', meaning: 'can' }, { char: '乐', meaning: 'happy' }],
  '不安': [{ char: '不', meaning: 'not' }, { char: '安', meaning: 'safe' }],
  '才能': [{ char: '才', meaning: 'only then' }, { char: '能', meaning: 'can' }],
  '可靠': [{ char: '可', meaning: 'can' }, { char: '靠', meaning: 'lean on' }],
  '不得不': [{ char: '不', meaning: 'not' }, { char: '得', meaning: 'get' }, { char: '不', meaning: 'not' }],
  '天空': [{ char: '天', meaning: 'sky' }, { char: '空', meaning: 'empty' }],
  '不必': [{ char: '不', meaning: 'not' }, { char: '必', meaning: 'must' }],
  '服装': [{ char: '服', meaning: 'clothing' }, { char: '装', meaning: 'pretend' }],
  '不断': [{ char: '不', meaning: 'not' }, { char: '断', meaning: 'break' }],
  '千万': [{ char: '千', meaning: 'thousand' }, { char: '万', meaning: 'ten thousand' }],
  '不论': [{ char: '不', meaning: 'not' }, { char: '论', meaning: 'theory' }],
  '飞行': [{ char: '飞', meaning: 'fly' }, { char: '行', meaning: 'go' }],
  '等待': [{ char: '等', meaning: 'wait' }, { char: '待', meaning: 'wait' }],
  '确定': [{ char: '确', meaning: 'certain' }, { char: '定', meaning: 'settle' }],
  '作者': [{ char: '作', meaning: 'make' }, { char: '者', meaning: '-er (suffix)' }],
  '确保': [{ char: '确', meaning: 'certain' }, { char: '保', meaning: 'protect' }],
  '京剧': [{ char: '京', meaning: 'capital' }, { char: '剧', meaning: 'drama' }],
  '确实': [{ char: '确', meaning: 'certain' }, { char: '实', meaning: 'real' }],
  '作品': [{ char: '作', meaning: 'make' }, { char: '品', meaning: 'product' }],
  '故乡': [{ char: '故', meaning: 'old' }, { char: '乡', meaning: 'village' }],
  '判断': [{ char: '判', meaning: 'judge' }, { char: '断', meaning: 'break' }],
  '足球': [{ char: '足', meaning: 'foot' }, { char: '球', meaning: 'ball' }],
  '广播': [{ char: '广', meaning: 'wide' }, { char: '播', meaning: 'broadcast' }],
  '个性': [{ char: '个', meaning: '(MW)' }, { char: '性', meaning: '-ness (suffix)' }],
  '足够': [{ char: '足', meaning: 'foot' }, { char: '够', meaning: 'enough' }],
  '广大': [{ char: '广', meaning: 'wide' }, { char: '大', meaning: 'big' }],
  '个人': [{ char: '个', meaning: '(MW)' }, { char: '人', meaning: 'person' }],
  '当中': [{ char: '当', meaning: 'when' }, { char: '中', meaning: 'middle' }],
  '当然': [{ char: '当', meaning: 'when' }, { char: '然', meaning: 'so' }],
  '痛苦': [{ char: '痛', meaning: 'painful' }, { char: '苦', meaning: 'bitter' }],
  '当地': [{ char: '当', meaning: 'when' }, { char: '地', meaning: 'ground' }],
  '吵架': [{ char: '吵', meaning: 'noisy' }, { char: '架', meaning: 'shelf' }],
  '当初': [{ char: '当', meaning: 'when' }, { char: '初', meaning: 'beginning' }],
  '母亲': [{ char: '母', meaning: 'mother' }, { char: '亲', meaning: 'close' }],
  '安装': [{ char: '安', meaning: 'safe' }, { char: '装', meaning: 'pretend' }],
  '安排': [{ char: '安', meaning: 'safe' }, { char: '排', meaning: 'row' }],
  '麻烦': [{ char: '麻', meaning: 'hemp' }, { char: '烦', meaning: 'annoyed' }],
  '啤酒': [{ char: '啤', meaning: 'beer' }, { char: '酒', meaning: 'alcohol' }],
  '牌子': [{ char: '牌', meaning: 'card' }, { char: '子', meaning: 'child' }],
  '纪念': [{ char: '纪', meaning: 'record' }, { char: '念', meaning: 'read aloud' }],
  '行李': [{ char: '行', meaning: 'go' }, { char: '李', meaning: 'plum' }],
  '纪录': [{ char: '纪', meaning: 'record' }, { char: '录', meaning: 'record' }],
  '阳光': [{ char: '阳', meaning: 'sun' }, { char: '光', meaning: 'light' }],
  '能力': [{ char: '能', meaning: 'can' }, { char: '力', meaning: 'force' }],
  '明确': [{ char: '明', meaning: 'bright' }, { char: '确', meaning: 'certain' }],
  '能不能': [{ char: '能', meaning: 'can' }, { char: '不', meaning: 'not' }, { char: '能', meaning: 'can' }],
  '明显': [{ char: '明', meaning: 'bright' }, { char: '显', meaning: 'show' }],
  '特色': [{ char: '特', meaning: 'special' }, { char: '色', meaning: 'color' }],
  '景色': [{ char: '景', meaning: 'scene' }, { char: '色', meaning: 'color' }],
  '后年': [{ char: '后', meaning: 'after' }, { char: '年', meaning: 'year' }],
  '后果': [{ char: '后', meaning: 'after' }, { char: '果', meaning: 'fruit' }],
  '裙子': [{ char: '裙', meaning: 'skirt' }, { char: '子', meaning: 'child' }],
  '后面': [{ char: '后', meaning: 'after' }, { char: '面', meaning: 'face' }],
  '退出': [{ char: '退', meaning: 'retreat' }, { char: '出', meaning: 'out' }],
  '属于': [{ char: '属', meaning: 'born in year of' }, { char: '于', meaning: 'at' }],
  '退休': [{ char: '退', meaning: 'retreat' }, { char: '休', meaning: 'rest' }],
  '老百姓': [{ char: '老', meaning: 'old' }, { char: '百', meaning: 'hundred' }, { char: '姓', meaning: 'surname (is)' }],
  '香蕉': [{ char: '香', meaning: 'fragrant' }, { char: '蕉', meaning: 'banana' }],
  '老板': [{ char: '老', meaning: 'old' }, { char: '板', meaning: 'board' }],
  '外面': [{ char: '外', meaning: 'outside' }, { char: '面', meaning: 'face' }],
  '从前': [{ char: '从', meaning: 'from' }, { char: '前', meaning: 'front' }],
  '外交': [{ char: '外', meaning: 'outside' }, { char: '交', meaning: 'hand over' }],
  '从事': [{ char: '从', meaning: 'from' }, { char: '事', meaning: 'matter' }],
  '外文': [{ char: '外', meaning: 'outside' }, { char: '文', meaning: 'writing' }],
  '从来': [{ char: '从', meaning: 'from' }, { char: '来', meaning: 'come' }],
  '价值': [{ char: '价', meaning: 'price' }, { char: '值', meaning: 'worth' }],
  '费用': [{ char: '费', meaning: 'fee' }, { char: '用', meaning: 'use' }],
  '观看': [{ char: '观', meaning: 'view' }, { char: '看', meaning: 'see' }],
  '绿茶': [{ char: '绿', meaning: 'green' }, { char: '茶', meaning: 'tea' }],
  '观众': [{ char: '观', meaning: 'view' }, { char: '众', meaning: 'crowd' }],
  '日常': [{ char: '日', meaning: 'day' }, { char: '常', meaning: 'often' }],
  '观察': [{ char: '观', meaning: 'view' }, { char: '察', meaning: 'inspect' }],
  '客观': [{ char: '客', meaning: 'guest' }, { char: '观', meaning: 'view' }],
  '观念': [{ char: '观', meaning: 'view' }, { char: '念', meaning: 'read aloud' }],
  '交往': [{ char: '交', meaning: 'hand over' }, { char: '往', meaning: 'toward' }],
  '代表': [{ char: '代', meaning: 'substitute' }, { char: '表', meaning: 'watch' }],
  '交警': [{ char: '交', meaning: 'hand over' }, { char: '警', meaning: 'alert' }],
  '长处': [{ char: '长', meaning: 'long' }, { char: '处', meaning: 'handle' }],
  '交费': [{ char: '交', meaning: 'hand over' }, { char: '费', meaning: 'fee' }],
  '社会': [{ char: '社', meaning: 'society' }, { char: '会', meaning: 'can' }],
  '交流': [{ char: '交', meaning: 'hand over' }, { char: '流', meaning: 'flow' }],
  '代表团': [{ char: '代', meaning: 'substitute' }, { char: '表', meaning: 'watch' }, { char: '团', meaning: 'group' }],
  '长期': [{ char: '长', meaning: 'long' }, { char: '期', meaning: 'period' }],
  '交易': [{ char: '交', meaning: 'hand over' }, { char: '易', meaning: 'easy' }],
  '长城': [{ char: '长', meaning: 'long' }, { char: '城', meaning: 'city' }],
  '并且': [{ char: '并', meaning: 'actually (not)' }, { char: '且', meaning: 'moreover' }],
  '皮包': [{ char: '皮', meaning: 'skin' }, { char: '包', meaning: 'bag' }],
  '写作': [{ char: '写', meaning: 'write' }, { char: '作', meaning: 'make' }],
  '责任': [{ char: '责', meaning: 'duty' }, { char: '任', meaning: 'appoint' }],
  '只有': [{ char: '只', meaning: 'only' }, { char: '有', meaning: 'have' }],
  '调查': [{ char: '调', meaning: 'transfer' }, { char: '查', meaning: 'check' }],
  '只好': [{ char: '只', meaning: 'only' }, { char: '好', meaning: 'good' }],
  '调整': [{ char: '调', meaning: 'transfer' }, { char: '整', meaning: 'whole' }],
  '只是': [{ char: '只', meaning: 'only' }, { char: '是', meaning: 'be' }],
  '部门': [{ char: '部', meaning: 'part' }, { char: '门', meaning: 'door' }],
  '造成': [{ char: '造', meaning: 'make' }, { char: '成', meaning: 'finish' }],
  '部长': [{ char: '部', meaning: 'part' }, { char: '长', meaning: 'long' }],
  '国庆': [{ char: '国', meaning: 'country' }, { char: '庆', meaning: 'celebrate' }],
  '乐队': [{ char: '乐', meaning: 'happy' }, { char: '队', meaning: 'team' }],
  '上衣': [{ char: '上', meaning: 'on' }, { char: '衣', meaning: 'clothes' }],
  '国内': [{ char: '国', meaning: 'country' }, { char: '内', meaning: 'within' }],
  '上升': [{ char: '上', meaning: 'on' }, { char: '升', meaning: 'rise' }],
  '乐观': [{ char: '乐', meaning: 'happy' }, { char: '观', meaning: 'view' }],
  '上面': [{ char: '上', meaning: 'on' }, { char: '面', meaning: 'face' }],
  '跳舞': [{ char: '跳', meaning: 'jump' }, { char: '舞', meaning: 'dance' }],
  '上来': [{ char: '上', meaning: 'on' }, { char: '来', meaning: 'come' }],
  '跳远': [{ char: '跳', meaning: 'jump' }, { char: '远', meaning: 'far' }],
  '上去': [{ char: '上', meaning: 'on' }, { char: '去', meaning: 'go' }],
  '跳高': [{ char: '跳', meaning: 'jump' }, { char: '高', meaning: 'tall' }],
  '武器': [{ char: '武', meaning: 'martial' }, { char: '器', meaning: 'device' }],
  '经营': [{ char: '经', meaning: 'pass' }, { char: '营', meaning: 'camp' }],
  '武术': [{ char: '武', meaning: 'martial' }, { char: '术', meaning: 'skill' }],
  '经济': [{ char: '经', meaning: 'pass' }, { char: '济', meaning: 'aid' }],
  '由于': [{ char: '由', meaning: 'from' }, { char: '于', meaning: 'at' }],
  '划船': [{ char: '划', meaning: 'plan' }, { char: '船', meaning: 'boat' }],
  '展开': [{ char: '展', meaning: 'unfold' }, { char: '开', meaning: 'open' }],
  '认可': [{ char: '认', meaning: 'recognize' }, { char: '可', meaning: 'can' }],
  '补充': [{ char: '补', meaning: 'mend' }, { char: '充', meaning: 'fill' }],
  '立刻': [{ char: '立', meaning: 'stand' }, { char: '刻', meaning: 'quarter (hour)' }],
  '失去': [{ char: '失', meaning: 'lose' }, { char: '去', meaning: 'go' }],
  '风险': [{ char: '风', meaning: 'wind' }, { char: '险', meaning: 'danger' }],
  '庆祝': [{ char: '庆', meaning: 'celebrate' }, { char: '祝', meaning: 'wish' }],
  '一方面': [{ char: '一', meaning: 'one' }, { char: '方', meaning: 'direction' }, { char: '面', meaning: 'face' }],
  '节约': [{ char: '节', meaning: 'festival' }, { char: '约', meaning: 'arrange to meet' }],
  '超级': [{ char: '超', meaning: 'exceed' }, { char: '级', meaning: 'level' }],
  '一切': [{ char: '一', meaning: 'one' }, { char: '切', meaning: 'cut' }],
  '熟人': [{ char: '熟', meaning: 'cooked' }, { char: '人', meaning: 'person' }],
  '迎接': [{ char: '迎', meaning: 'welcome' }, { char: '接', meaning: 'receive' }],
  '哈哈': [{ char: '哈', meaning: 'ha' }, { char: '哈', meaning: 'ha' }],
  '难度': [{ char: '难', meaning: 'hard' }, { char: '度', meaning: 'degree' }],
  '主动': [{ char: '主', meaning: 'main' }, { char: '动', meaning: 'move' }],
  '难道': [{ char: '难', meaning: 'hard' }, { char: '道', meaning: 'way' }],
  '主任': [{ char: '主', meaning: 'main' }, { char: '任', meaning: 'appoint' }],
  '要是': [{ char: '要', meaning: 'want' }, { char: '是', meaning: 'be' }],
  '主持': [{ char: '主', meaning: 'main' }, { char: '持', meaning: 'hold' }],
  '主意': [{ char: '主', meaning: 'main' }, { char: '意', meaning: 'meaning' }],
  '底下': [{ char: '底', meaning: 'bottom' }, { char: '下', meaning: 'off' }],
  '主张': [{ char: '主', meaning: 'main' }, { char: '张', meaning: 'stretch' }],
  '听众': [{ char: '听', meaning: 'listen' }, { char: '众', meaning: 'crowd' }],
  '单元': [{ char: '单', meaning: 'single' }, { char: '元', meaning: 'yuan' }],
  '听力': [{ char: '听', meaning: 'listen' }, { char: '力', meaning: 'force' }],
  '困难': [{ char: '困', meaning: 'sleepy' }, { char: '难', meaning: 'hard' }],
  '简直': [{ char: '简', meaning: 'simple' }, { char: '直', meaning: 'straight' }],
  '预计': [{ char: '预', meaning: 'advance' }, { char: '计', meaning: 'count' }],
  '为了': [{ char: '为', meaning: 'for' }, { char: '了', meaning: '(done)' }],
  '简单': [{ char: '简', meaning: 'simple' }, { char: '单', meaning: 'single' }],
  '预习': [{ char: '预', meaning: 'advance' }, { char: '习', meaning: 'practice' }],
  '极了': [{ char: '极', meaning: 'extreme' }, { char: '了', meaning: '(done)' }],
  '预防': [{ char: '预', meaning: 'advance' }, { char: '防', meaning: 'guard against' }],
  '裤子': [{ char: '裤', meaning: 'pants' }, { char: '子', meaning: 'child' }],
  '预报': [{ char: '预', meaning: 'advance' }, { char: '报', meaning: 'newspaper' }],
  '目前': [{ char: '目', meaning: 'eye' }, { char: '前', meaning: 'front' }],
  '重大': [{ char: '重', meaning: 'heavy' }, { char: '大', meaning: 'big' }],
  '更加': [{ char: '更', meaning: 'more' }, { char: '加', meaning: 'add' }],
  '目标': [{ char: '目', meaning: 'eye' }, { char: '标', meaning: 'mark' }],
  '往往': [{ char: '往', meaning: 'toward' }, { char: '往', meaning: 'toward' }],
  '高速公路': [{ char: '高', meaning: 'tall' }, { char: '速', meaning: 'speed' }, { char: '公', meaning: 'public' }, { char: '路', meaning: 'road' }],
  '屋子': [{ char: '屋', meaning: 'house' }, { char: '子', meaning: 'child' }],
  '背后': [{ char: '背', meaning: 'carry on back' }, { char: '后', meaning: 'after' }],
  '高速': [{ char: '高', meaning: 'tall' }, { char: '速', meaning: 'speed' }],
  '如何': [{ char: '如', meaning: 'like' }, { char: '何', meaning: 'what' }],
  '导演': [{ char: '导', meaning: 'guide' }, { char: '演', meaning: 'perform' }],
  '放到': [{ char: '放', meaning: 'put' }, { char: '到', meaning: 'reach' }],
  '共有': [{ char: '共', meaning: 'common' }, { char: '有', meaning: 'have' }],
  '谈判': [{ char: '谈', meaning: 'talk' }, { char: '判', meaning: 'judge' }],
  '思想': [{ char: '思', meaning: 'thought' }, { char: '想', meaning: 'think' }],
  '共同': [{ char: '共', meaning: 'common' }, { char: '同', meaning: 'same' }],
  '谈话': [{ char: '谈', meaning: 'talk' }, { char: '话', meaning: 'speech' }],
  '愿望': [{ char: '愿', meaning: 'wish' }, { char: '望', meaning: 'hope' }],
  '双方': [{ char: '双', meaning: 'pair' }, { char: '方', meaning: 'direction' }],
  '对象': [{ char: '对', meaning: 'right' }, { char: '象', meaning: 'image' }],
  '联合国': [{ char: '联', meaning: 'connect' }, { char: '合', meaning: 'close' }, { char: '国', meaning: 'country' }],
  '对手': [{ char: '对', meaning: 'right' }, { char: '手', meaning: 'hand' }],
  '苹果': [{ char: '苹', meaning: 'apple' }, { char: '果', meaning: 'fruit' }],
  '联系': [{ char: '联', meaning: 'connect' }, { char: '系', meaning: 'department' }],
  '对方': [{ char: '对', meaning: 'right' }, { char: '方', meaning: 'direction' }],
  '联合': [{ char: '联', meaning: 'connect' }, { char: '合', meaning: 'close' }],
  '对待': [{ char: '对', meaning: 'right' }, { char: '待', meaning: 'wait' }],
  '防止': [{ char: '防', meaning: 'guard against' }, { char: '止', meaning: 'stop' }],
  '教练': [{ char: '教', meaning: 'teach' }, { char: '练', meaning: 'practice' }],
  '男子': [{ char: '男', meaning: 'male' }, { char: '子', meaning: 'child' }],
  '教材': [{ char: '教', meaning: 'teach' }, { char: '材', meaning: 'material' }],
  '文字': [{ char: '文', meaning: 'writing' }, { char: '字', meaning: 'character' }],
  '和平': [{ char: '和', meaning: 'and' }, { char: '平', meaning: 'level' }],
  '文学': [{ char: '文', meaning: 'writing' }, { char: '学', meaning: 'study' }],
  '意义': [{ char: '意', meaning: 'meaning' }, { char: '义', meaning: 'justice' }],
  '文件': [{ char: '文', meaning: 'writing' }, { char: '件', meaning: 'item' }],
  '命运': [{ char: '命', meaning: 'life' }, { char: '运', meaning: 'transport' }],
  '干吗': [{ char: '干', meaning: 'dry' }, { char: '吗', meaning: '(question)' }],
  '文明': [{ char: '文', meaning: 'writing' }, { char: '明', meaning: 'bright' }],
  '希望': [{ char: '希', meaning: 'hope' }, { char: '望', meaning: 'hope' }],
  '文章': [{ char: '文', meaning: 'writing' }, { char: '章', meaning: 'chapter' }],
  '意外': [{ char: '意', meaning: 'meaning' }, { char: '外', meaning: 'outside' }],
  '文化': [{ char: '文', meaning: 'writing' }, { char: '化', meaning: '-ize (suffix)' }],
  '性格': [{ char: '性', meaning: '-ness (suffix)' }, { char: '格', meaning: 'grid' }],
  '通常': [{ char: '通', meaning: 'through' }, { char: '常', meaning: 'often' }],
  '通信': [{ char: '通', meaning: 'through' }, { char: '信', meaning: 'trust' }],
  '性别': [{ char: '性', meaning: '-ness (suffix)' }, { char: '别', meaning: 'don\'t' }],
  '农民': [{ char: '农', meaning: 'farmer' }, { char: '民', meaning: 'people' }],
  '理论': [{ char: '理', meaning: 'reason' }, { char: '论', meaning: 'theory' }],
  '农村': [{ char: '农', meaning: 'farmer' }, { char: '村', meaning: 'village' }],
  '理解': [{ char: '理', meaning: 'reason' }, { char: '解', meaning: 'untie' }],
  '农业': [{ char: '农', meaning: 'farmer' }, { char: '业', meaning: 'business' }],
  '理由': [{ char: '理', meaning: 'reason' }, { char: '由', meaning: 'from' }],
  '慢慢': [{ char: '慢', meaning: 'slow' }, { char: '慢', meaning: 'slow' }],
  '理发': [{ char: '理', meaning: 'reason' }, { char: '发', meaning: 'send' }],
  '胜利': [{ char: '胜', meaning: 'win' }, { char: '利', meaning: 'sharp' }],
  '变为': [{ char: '变', meaning: 'change' }, { char: '为', meaning: 'for' }],
  '初中': [{ char: '初', meaning: 'beginning' }, { char: '中', meaning: 'middle' }],
  '变化': [{ char: '变', meaning: 'change' }, { char: '化', meaning: '-ize (suffix)' }],
  '初步': [{ char: '初', meaning: 'beginning' }, { char: '步', meaning: 'step' }],
  '食品': [{ char: '食', meaning: 'food' }, { char: '品', meaning: 'product' }],
  '初级': [{ char: '初', meaning: 'beginning' }, { char: '级', meaning: 'level' }],
  '紧张': [{ char: '紧', meaning: 'urgent' }, { char: '张', meaning: 'stretch' }],
  '总结': [{ char: '总', meaning: 'always' }, { char: '结', meaning: 'tie' }],
  '左右': [{ char: '左', meaning: 'left' }, { char: '右', meaning: 'right' }],
  '留学': [{ char: '留', meaning: 'stay' }, { char: '学', meaning: 'study' }],
  '情况': [{ char: '情', meaning: 'feeling' }, { char: '况', meaning: 'condition' }],
  '复印': [{ char: '复', meaning: 'repeat' }, { char: '印', meaning: 'print' }],
  '民族': [{ char: '民', meaning: 'people' }, { char: '族', meaning: 'clan' }],
  '情感': [{ char: '情', meaning: 'feeling' }, { char: '感', meaning: 'feel' }],
  '复杂': [{ char: '复', meaning: 'repeat' }, { char: '杂', meaning: 'mixed' }],
  '民间': [{ char: '民', meaning: 'people' }, { char: '间', meaning: 'between' }],
  '事业': [{ char: '事', meaning: 'matter' }, { char: '业', meaning: 'business' }],
  '传说': [{ char: '传', meaning: 'pass on' }, { char: '说', meaning: 'speak' }],
  '事故': [{ char: '事', meaning: 'matter' }, { char: '故', meaning: 'old' }],
  '传来': [{ char: '传', meaning: 'pass on' }, { char: '来', meaning: 'come' }],
  '事件': [{ char: '事', meaning: 'matter' }, { char: '件', meaning: 'item' }],
  '传播': [{ char: '传', meaning: 'pass on' }, { char: '播', meaning: 'broadcast' }],
  '奇怪': [{ char: '奇', meaning: 'strange' }, { char: '怪', meaning: 'weird' }],
  '南部': [{ char: '南', meaning: 'south' }, { char: '部', meaning: 'part' }],
  '书架': [{ char: '书', meaning: 'book' }, { char: '架', meaning: 'shelf' }],
  '信任': [{ char: '信', meaning: 'trust' }, { char: '任', meaning: 'appoint' }],
  '争取': [{ char: '争', meaning: 'compete' }, { char: '取', meaning: 'take' }],
  '根本': [{ char: '根', meaning: 'root' }, { char: '本', meaning: 'measure word (book' }],
  '信封': [{ char: '信', meaning: 'trust' }, { char: '封', meaning: 'seal' }],
  '内心': [{ char: '内', meaning: 'within' }, { char: '心', meaning: 'heart' }],
  '铁路': [{ char: '铁', meaning: 'iron' }, { char: '路', meaning: 'road' }],
  '内容': [{ char: '内', meaning: 'within' }, { char: '容', meaning: 'contain' }],
  '实力': [{ char: '实', meaning: 'real' }, { char: '力', meaning: 'force' }],
  '规范': [{ char: '规', meaning: 'rule' }, { char: '范', meaning: 'model' }],
  '实验': [{ char: '实', meaning: 'real' }, { char: '验', meaning: 'test' }],
  '团结': [{ char: '团', meaning: 'group' }, { char: '结', meaning: 'tie' }],
  '实际上': [{ char: '实', meaning: 'real' }, { char: '际', meaning: 'border' }, { char: '上', meaning: 'on' }],
  '海关': [{ char: '海', meaning: 'sea' }, { char: '关', meaning: 'close' }],
  '实行': [{ char: '实', meaning: 'real' }, { char: '行', meaning: 'go' }],
  '规定': [{ char: '规', meaning: 'rule' }, { char: '定', meaning: 'settle' }],
  '实验室': [{ char: '实', meaning: 'real' }, { char: '验', meaning: 'test' }, { char: '室', meaning: 'room' }],
  '大约': [{ char: '大', meaning: 'big' }, { char: '约', meaning: 'arrange to meet' }],
  '保持': [{ char: '保', meaning: 'protect' }, { char: '持', meaning: 'hold' }],
  '大使馆': [{ char: '大', meaning: 'big' }, { char: '使', meaning: 'make' }, { char: '馆', meaning: 'hall' }],
  '好奇': [{ char: '好', meaning: 'good' }, { char: '奇', meaning: 'strange' }],
  '方式': [{ char: '方', meaning: 'direction' }, { char: '式', meaning: 'style' }],
  '大夫': [{ char: '大', meaning: 'big' }, { char: '夫', meaning: 'husband' }],
  '保存': [{ char: '保', meaning: 'protect' }, { char: '存', meaning: 'save' }],
  '好好': [{ char: '好', meaning: 'good' }, { char: '好', meaning: 'good' }],
  '保安': [{ char: '保', meaning: 'protect' }, { char: '安', meaning: 'safe' }],
  '保留': [{ char: '保', meaning: 'protect' }, { char: '留', meaning: 'stay' }],
  '负责': [{ char: '负', meaning: 'carry' }, { char: '责', meaning: 'duty' }],
  '大概': [{ char: '大', meaning: 'big' }, { char: '概', meaning: 'general' }],
  '保证': [{ char: '保', meaning: 'protect' }, { char: '证', meaning: 'certificate' }],
  '区别': [{ char: '区', meaning: 'district' }, { char: '别', meaning: 'don\'t' }],
  '保险': [{ char: '保', meaning: 'protect' }, { char: '险', meaning: 'danger' }],
  '同意': [{ char: '同', meaning: 'same' }, { char: '意', meaning: 'meaning' }],
  '概念': [{ char: '概', meaning: 'general' }, { char: '念', meaning: 'read aloud' }],
  '商业': [{ char: '商', meaning: 'merchant' }, { char: '业', meaning: 'business' }],
  '把握': [{ char: '把', meaning: 'hold' }, { char: '握', meaning: 'grip' }],
  '商品': [{ char: '商', meaning: 'merchant' }, { char: '品', meaning: 'product' }],
  '记者': [{ char: '记', meaning: 'remember' }, { char: '者', meaning: '-er (suffix)' }],
  '达到': [{ char: '达', meaning: 'reach' }, { char: '到', meaning: 'reach' }],
  '记录': [{ char: '记', meaning: 'remember' }, { char: '录', meaning: 'record' }],
  '转变': [{ char: '转', meaning: 'turn' }, { char: '变', meaning: 'change' }],
  '邮箱': [{ char: '邮', meaning: 'mail' }, { char: '箱', meaning: 'box' }],
  '科技': [{ char: '科', meaning: 'subject' }, { char: '技', meaning: 'skill' }],
  '邮件': [{ char: '邮', meaning: 'mail' }, { char: '件', meaning: 'item' }],
  '害怕': [{ char: '害', meaning: 'harm' }, { char: '怕', meaning: 'afraid' }],
  '正式': [{ char: '正', meaning: 'just' }, { char: '式', meaning: 'style' }],
  '邮票': [{ char: '邮', meaning: 'mail' }, { char: '票', meaning: 'ticket' }],
  '播放': [{ char: '播', meaning: 'broadcast' }, { char: '放', meaning: 'put' }],
  '手续': [{ char: '手', meaning: 'hand' }, { char: '续', meaning: 'continue' }],
  '播出': [{ char: '播', meaning: 'broadcast' }, { char: '出', meaning: 'out' }],
  '手指': [{ char: '手', meaning: 'hand' }, { char: '指', meaning: 'point at' }],
  '环保': [{ char: '环', meaning: 'ring' }, { char: '保', meaning: 'protect' }],
  '短裤': [{ char: '短', meaning: 'short' }, { char: '裤', meaning: 'pants' }],
  '环境': [{ char: '环', meaning: 'ring' }, { char: '境', meaning: 'boundary' }],
  '短期': [{ char: '短', meaning: 'short' }, { char: '期', meaning: 'period' }],
  '图画': [{ char: '图', meaning: 'picture' }, { char: '画', meaning: 'painting' }],
  '伟大': [{ char: '伟', meaning: 'great' }, { char: '大', meaning: 'big' }],
  '短处': [{ char: '短', meaning: 'short' }, { char: '处', meaning: 'handle' }],
  '称为': [{ char: '称', meaning: 'call' }, { char: '为', meaning: 'for' }],
  '杂志': [{ char: '杂', meaning: 'mixed' }, { char: '志', meaning: 'aspire' }],
  '访问': [{ char: '访', meaning: 'visit' }, { char: '问', meaning: 'ask' }],
  '前进': [{ char: '前', meaning: 'front' }, { char: '进', meaning: 'enter' }],
  '建立': [{ char: '建', meaning: 'build' }, { char: '立', meaning: 'stand' }],
  '前往': [{ char: '前', meaning: 'front' }, { char: '往', meaning: 'toward' }],
  '建成': [{ char: '建', meaning: 'build' }, { char: '成', meaning: 'finish' }],
  '衣架': [{ char: '衣', meaning: 'clothes' }, { char: '架', meaning: 'shelf' }],
  '建议': [{ char: '建', meaning: 'build' }, { char: '议', meaning: 'discuss' }],
  '需要': [{ char: '需', meaning: 'need' }, { char: '要', meaning: 'want' }],
  '资格': [{ char: '资', meaning: 'resource' }, { char: '格', meaning: 'grid' }],
  '范围': [{ char: '范', meaning: 'model' }, { char: '围', meaning: 'surround' }],
  '需求': [{ char: '需', meaning: 'need' }, { char: '求', meaning: 'beg' }],
  '资金': [{ char: '资', meaning: 'resource' }, { char: '金', meaning: 'gold' }],
  '组合': [{ char: '组', meaning: 'group' }, { char: '合', meaning: 'close' }],
  '状况': [{ char: '状', meaning: 'state' }, { char: '况', meaning: 'condition' }],
  '缺点': [{ char: '缺', meaning: 'lack' }, { char: '点', meaning: 'point' }],
  '状态': [{ char: '状', meaning: 'state' }, { char: '态', meaning: 'state' }],
  '现金': [{ char: '现', meaning: 'appear' }, { char: '金', meaning: 'gold' }],
  '宣传': [{ char: '宣', meaning: 'declare' }, { char: '传', meaning: 'pass on' }],
  '现代': [{ char: '现', meaning: 'appear' }, { char: '代', meaning: 'substitute' }],
  '强调': [{ char: '强', meaning: 'strong' }, { char: '调', meaning: 'transfer' }],
  '现场': [{ char: '现', meaning: 'appear' }, { char: '场', meaning: 'field' }],
  '除了': [{ char: '除', meaning: 'divide' }, { char: '了', meaning: '(done)' }],
  '现实': [{ char: '现', meaning: 'appear' }, { char: '实', meaning: 'real' }],
  '宣布': [{ char: '宣', meaning: 'declare' }, { char: '布', meaning: 'cloth' }],
  '现象': [{ char: '现', meaning: 'appear' }, { char: '象', meaning: 'image' }],
  '强大': [{ char: '强', meaning: 'strong' }, { char: '大', meaning: 'big' }],
  '打听': [{ char: '打', meaning: 'do' }, { char: '听', meaning: 'listen' }],
  '艺术': [{ char: '艺', meaning: 'art' }, { char: '术', meaning: 'skill' }],
  '东部': [{ char: '东', meaning: 'east' }, { char: '部', meaning: 'part' }],
  '打破': [{ char: '打', meaning: 'do' }, { char: '破', meaning: 'broken' }],
  '警察': [{ char: '警', meaning: 'alert' }, { char: '察', meaning: 'inspect' }],
  '热烈': [{ char: '热', meaning: 'hot' }, { char: '烈', meaning: 'intense' }],
  '必要': [{ char: '必', meaning: 'must' }, { char: '要', meaning: 'want' }],
  '没用': [{ char: '没', meaning: 'not' }, { char: '用', meaning: 'use' }],
  '热爱': [{ char: '热', meaning: 'hot' }, { char: '爱', meaning: 'love' }],
  '必然': [{ char: '必', meaning: 'must' }, { char: '然', meaning: 'so' }],
  '有利': [{ char: '有', meaning: 'have' }, { char: '利', meaning: 'sharp' }],
  '发生': [{ char: '发', meaning: 'send' }, { char: '生', meaning: 'life' }],
  '有的是': [{ char: '有', meaning: 'have' }, { char: '的', meaning: '(possessive)' }, { char: '是', meaning: 'be' }],
  '发展': [{ char: '发', meaning: 'send' }, { char: '展', meaning: 'unfold' }],
  '有效': [{ char: '有', meaning: 'have' }, { char: '效', meaning: 'effect' }],
  '发明': [{ char: '发', meaning: 'send' }, { char: '明', meaning: 'bright' }],
  '会议': [{ char: '会', meaning: 'can' }, { char: '议', meaning: 'discuss' }],
  '发动': [{ char: '发', meaning: 'send' }, { char: '动', meaning: 'move' }],
  '类似': [{ char: '类', meaning: 'category' }, { char: '似', meaning: 'resemble' }],
  '发言': [{ char: '发', meaning: 'send' }, { char: '言', meaning: 'speech' }],
  '题目': [{ char: '题', meaning: 'topic' }, { char: '目', meaning: 'eye' }],
  '发出': [{ char: '发', meaning: 'send' }, { char: '出', meaning: 'out' }],
  '会员': [{ char: '会', meaning: 'can' }, { char: '员', meaning: 'member' }],
  '发送': [{ char: '发', meaning: 'send' }, { char: '送', meaning: 'send' }],
  '容易': [{ char: '容', meaning: 'contain' }, { char: '易', meaning: 'easy' }],
  '发达': [{ char: '发', meaning: 'send' }, { char: '达', meaning: 'reach' }],
  '发表': [{ char: '发', meaning: 'send' }, { char: '表', meaning: 'watch' }],
  '危险': [{ char: '危', meaning: 'danger' }, { char: '险', meaning: 'danger' }],
  '美食': [{ char: '美', meaning: 'beautiful' }, { char: '食', meaning: 'food' }],
  '危害': [{ char: '危', meaning: 'danger' }, { char: '害', meaning: 'harm' }],
  '美元': [{ char: '美', meaning: 'beautiful' }, { char: '元', meaning: 'yuan' }],
  '评价': [{ char: '评', meaning: 'comment' }, { char: '价', meaning: 'price' }],
  '加强': [{ char: '加', meaning: 'add' }, { char: '强', meaning: 'strong' }],
  '至少': [{ char: '至', meaning: 'reach' }, { char: '少', meaning: 'few' }],
  '加工': [{ char: '加', meaning: 'add' }, { char: '工', meaning: 'work' }],
  '速度': [{ char: '速', meaning: 'speed' }, { char: '度', meaning: 'degree' }],
  '就是': [{ char: '就', meaning: 'then' }, { char: '是', meaning: 'be' }],
  '木头': [{ char: '木', meaning: 'wood' }, { char: '头', meaning: 'head' }],
  '加快': [{ char: '加', meaning: 'add' }, { char: '快', meaning: 'fast' }],
  '至今': [{ char: '至', meaning: 'reach' }, { char: '今', meaning: 'today' }],
  '就业': [{ char: '就', meaning: 'then' }, { char: '业', meaning: 'business' }],
  '举办': [{ char: '举', meaning: 'lift' }, { char: '办', meaning: 'handle' }],
  '地区': [{ char: '地', meaning: 'ground' }, { char: '区', meaning: 'district' }],
  '及时': [{ char: '及', meaning: 'reach' }, { char: '时', meaning: 'time' }],
  '深入': [{ char: '深', meaning: 'deep' }, { char: '入', meaning: 'enter' }],
  '本事': [{ char: '本', meaning: 'measure word (book' }, { char: '事', meaning: 'matter' }],
  '真实': [{ char: '真', meaning: 'true' }, { char: '实', meaning: 'real' }],
  '集中': [{ char: '集', meaning: 'gather' }, { char: '中', meaning: 'middle' }],
  '本领': [{ char: '本', meaning: 'measure word (book' }, { char: '领', meaning: 'receive' }],
  '深刻': [{ char: '深', meaning: 'deep' }, { char: '刻', meaning: 'quarter (hour)' }],
  '集体': [{ char: '集', meaning: 'gather' }, { char: '体', meaning: 'body' }],
  '本来': [{ char: '本', meaning: 'measure word (book' }, { char: '来', meaning: 'come' }],
  '话题': [{ char: '话', meaning: 'speech' }, { char: '题', meaning: 'topic' }],
  '面积': [{ char: '面', meaning: 'face' }, { char: '积', meaning: 'accumulate' }],
  '话剧': [{ char: '话', meaning: 'speech' }, { char: '剧', meaning: 'drama' }],
  '面对': [{ char: '面', meaning: 'face' }, { char: '对', meaning: 'right' }],
  '彩色': [{ char: '彩', meaning: 'colorful' }, { char: '色', meaning: 'color' }],
  '房屋': [{ char: '房', meaning: 'room' }, { char: '屋', meaning: 'house' }],
  '功能': [{ char: '功', meaning: 'merit' }, { char: '能', meaning: 'can' }],
  '房东': [{ char: '房', meaning: 'room' }, { char: '东', meaning: 'east' }],
  '功课': [{ char: '功', meaning: 'merit' }, { char: '课', meaning: 'lesson' }],
  '房租': [{ char: '房', meaning: 'room' }, { char: '租', meaning: 'rent' }],
  '功夫': [{ char: '功', meaning: 'merit' }, { char: '夫', meaning: 'husband' }],
  '职业': [{ char: '职', meaning: 'duty' }, { char: '业', meaning: 'business' }],
  '各位': [{ char: '各', meaning: 'each' }, { char: '位', meaning: 'position' }],
  '积极': [{ char: '积', meaning: 'accumulate' }, { char: '极', meaning: 'extreme' }],
  '各种': [{ char: '各', meaning: 'each' }, { char: '种', meaning: 'kind' }],
  '职工': [{ char: '职', meaning: 'duty' }, { char: '工', meaning: 'work' }],
  '消息': [{ char: '消', meaning: 'vanish' }, { char: '息', meaning: 'breath' }],
  '机器': [{ char: '机', meaning: 'machine' }, { char: '器', meaning: 'device' }],
  '消费': [{ char: '消', meaning: 'vanish' }, { char: '费', meaning: 'fee' }],
  '指导': [{ char: '指', meaning: 'point at' }, { char: '导', meaning: 'guide' }],
  '据说': [{ char: '据', meaning: 'according to' }, { char: '说', meaning: 'speak' }],
  '消失': [{ char: '消', meaning: 'vanish' }, { char: '失', meaning: 'lose' }],
  '影视': [{ char: '影', meaning: 'shadow' }, { char: '视', meaning: 'view' }],
  '恐怕': [{ char: '恐', meaning: 'fear' }, { char: '怕', meaning: 'afraid' }],
  '推开': [{ char: '推', meaning: 'push' }, { char: '开', meaning: 'open' }],
  '得分': [{ char: '得', meaning: 'get' }, { char: '分', meaning: 'minute' }],
  '程度': [{ char: '程', meaning: 'process' }, { char: '度', meaning: 'degree' }],
  '毛病': [{ char: '毛', meaning: 'dime (0.1 yuan)' }, { char: '病', meaning: 'sick' }],
  '推进': [{ char: '推', meaning: 'push' }, { char: '进', meaning: 'enter' }],
  '暖和': [{ char: '暖', meaning: 'warm' }, { char: '和', meaning: 'and' }],
  '白菜': [{ char: '白', meaning: 'white' }, { char: '菜', meaning: 'dish' }],
  '请教': [{ char: '请', meaning: 'please' }, { char: '教', meaning: 'teach' }],
  '技术': [{ char: '技', meaning: 'skill' }, { char: '术', meaning: 'skill' }],
  '里面': [{ char: '里', meaning: 'inside' }, { char: '面', meaning: 'face' }],
  '训练': [{ char: '训', meaning: 'train' }, { char: '练', meaning: 'practice' }],
  '始终': [{ char: '始', meaning: 'begin' }, { char: '终', meaning: 'end' }],
  '应用': [{ char: '应', meaning: 'should' }, { char: '用', meaning: 'use' }],
  '赶快': [{ char: '赶', meaning: 'hurry' }, { char: '快', meaning: 'fast' }],
  '球迷': [{ char: '球', meaning: 'ball' }, { char: '迷', meaning: 'fan' }],
  '赶到': [{ char: '赶', meaning: 'hurry' }, { char: '到', meaning: 'reach' }],
  '应当': [{ char: '应', meaning: 'should' }, { char: '当', meaning: 'when' }],
  '舞台': [{ char: '舞', meaning: 'dance' }, { char: '台', meaning: 'platform' }],
  '姑娘': [{ char: '姑', meaning: 'aunt' }, { char: '娘', meaning: 'lady' }],
  '红酒': [{ char: '红', meaning: 'red' }, { char: '酒', meaning: 'alcohol' }],
  '公民': [{ char: '公', meaning: 'public' }, { char: '民', meaning: 'people' }],
  '奶茶': [{ char: '奶', meaning: 'milk' }, { char: '茶', meaning: 'tea' }],
  '红茶': [{ char: '红', meaning: 'red' }, { char: '茶', meaning: 'tea' }],
  '公务员': [{ char: '公', meaning: 'public' }, { char: '务', meaning: 'affairs' }, { char: '员', meaning: 'member' }],
  '决赛': [{ char: '决', meaning: 'decide' }, { char: '赛', meaning: 'race' }],
  '公布': [{ char: '公', meaning: 'public' }, { char: '布', meaning: 'cloth' }],
  '公共': [{ char: '公', meaning: 'public' }, { char: '共', meaning: 'common' }],
  '女子': [{ char: '女', meaning: 'female' }, { char: '子', meaning: 'child' }],
  '公开': [{ char: '公', meaning: 'public' }, { char: '开', meaning: 'open' }],
  '决心': [{ char: '决', meaning: 'decide' }, { char: '心', meaning: 'heart' }],
  '创业': [{ char: '创', meaning: 'create' }, { char: '业', meaning: 'business' }],
  '生意': [{ char: '生', meaning: 'life' }, { char: '意', meaning: 'meaning' }],
  '决定': [{ char: '决', meaning: 'decide' }, { char: '定', meaning: 'settle' }],
  '生长': [{ char: '生', meaning: 'life' }, { char: '长', meaning: 'long' }],
  '学费': [{ char: '学', meaning: 'study' }, { char: '费', meaning: 'fee' }],
  '生命': [{ char: '生', meaning: 'life' }, { char: '命', meaning: 'life' }],
  '创新': [{ char: '创', meaning: 'create' }, { char: '新', meaning: 'new' }],
  '生动': [{ char: '生', meaning: 'life' }, { char: '动', meaning: 'move' }],
  '基础': [{ char: '基', meaning: 'base' }, { char: '础', meaning: 'foundation' }],
  '生产': [{ char: '生', meaning: 'life' }, { char: '产', meaning: 'produce' }],
  '基本上': [{ char: '基', meaning: 'base' }, { char: '本', meaning: 'measure word (book' }, { char: '上', meaning: 'on' }],
  '生存': [{ char: '生', meaning: 'life' }, { char: '存', meaning: 'save' }],
  '基本': [{ char: '基', meaning: 'base' }, { char: '本', meaning: 'measure word (book' }],
  '压力': [{ char: '压', meaning: 'press' }, { char: '力', meaning: 'force' }],
  '整天': [{ char: '整', meaning: 'whole' }, { char: '天', meaning: 'sky' }],
  '收音机': [{ char: '收', meaning: 'receive' }, { char: '音', meaning: 'sound' }, { char: '机', meaning: 'machine' }],
  '整齐': [{ char: '整', meaning: 'whole' }, { char: '齐', meaning: 'neat' }],
  '坚持': [{ char: '坚', meaning: 'firm' }, { char: '持', meaning: 'hold' }],
  '整理': [{ char: '整', meaning: 'whole' }, { char: '理', meaning: 'reason' }],
  '收看': [{ char: '收', meaning: 'receive' }, { char: '看', meaning: 'see' }],
  '进一步': [{ char: '进', meaning: 'enter' }, { char: '一', meaning: 'one' }, { char: '步', meaning: 'step' }],
  '爱心': [{ char: '爱', meaning: 'love' }, { char: '心', meaning: 'heart' }],
  '收听': [{ char: '收', meaning: 'receive' }, { char: '听', meaning: 'listen' }],
  '领导': [{ char: '领', meaning: 'receive' }, { char: '导', meaning: 'guide' }],
  '收费': [{ char: '收', meaning: 'receive' }, { char: '费', meaning: 'fee' }],
  '另一方面': [{ char: '另', meaning: 'another' }, { char: '一', meaning: 'one' }, { char: '方', meaning: 'direction' }, { char: '面', meaning: 'face' }],
  '其实': [{ char: '其', meaning: 'its' }, { char: '实', meaning: 'real' }],
  '读者': [{ char: '读', meaning: 'read' }, { char: '者', meaning: '-er (suffix)' }],
  '其次': [{ char: '其', meaning: 'its' }, { char: '次', meaning: 'time (occurrence)' }],
  '尽量': [{ char: '尽', meaning: 'exhaust' }, { char: '量', meaning: 'measure' }],
  '另外': [{ char: '另', meaning: 'another' }, { char: '外', meaning: 'outside' }],
  '丰富': [{ char: '丰', meaning: 'abundant' }, { char: '富', meaning: 'rich' }],
  '报到': [{ char: '报', meaning: 'newspaper' }, { char: '到', meaning: 'reach' }],
  '标准': [{ char: '标', meaning: 'mark' }, { char: '准', meaning: 'accurate' }],
  '利用': [{ char: '利', meaning: 'sharp' }, { char: '用', meaning: 'use' }],
  '标题': [{ char: '标', meaning: 'mark' }, { char: '题', meaning: 'topic' }],
  '精神': [{ char: '精', meaning: 'essence' }, { char: '神', meaning: 'spirit' }],
  '设计': [{ char: '设', meaning: 'set up' }, { char: '计', meaning: 'count' }],
  '终于': [{ char: '终', meaning: 'end' }, { char: '于', meaning: 'at' }],
  '精彩': [{ char: '精', meaning: 'essence' }, { char: '彩', meaning: 'colorful' }],
  '设备': [{ char: '设', meaning: 'set up' }, { char: '备', meaning: 'prepare' }],
  '队员': [{ char: '队', meaning: 'team' }, { char: '员', meaning: 'member' }],
  '设立': [{ char: '设', meaning: 'set up' }, { char: '立', meaning: 'stand' }],
  '继续': [{ char: '继', meaning: 'continue' }, { char: '续', meaning: 'continue' }],
  '考验': [{ char: '考', meaning: 'test' }, { char: '验', meaning: 'test' }],
  '任何': [{ char: '任', meaning: 'appoint' }, { char: '何', meaning: 'what' }],
  '反正': [{ char: '反', meaning: 'opposite' }, { char: '正', meaning: 'just' }],
  '将来': [{ char: '将', meaning: 'will' }, { char: '来', meaning: 'come' }],
  '反应': [{ char: '反', meaning: 'opposite' }, { char: '应', meaning: 'should' }],
  '人民': [{ char: '人', meaning: 'person' }, { char: '民', meaning: 'people' }],
  '温暖': [{ char: '温', meaning: 'warm' }, { char: '暖', meaning: 'warm' }],
  '人类': [{ char: '人', meaning: 'person' }, { char: '类', meaning: 'category' }],
  '全球': [{ char: '全', meaning: 'all' }, { char: '球', meaning: 'ball' }],
  '人员': [{ char: '人', meaning: 'person' }, { char: '员', meaning: 'member' }],
  '反复': [{ char: '反', meaning: 'opposite' }, { char: '复', meaning: 'repeat' }],
  '人民币': [{ char: '人', meaning: 'person' }, { char: '民', meaning: 'people' }, { char: '币', meaning: 'currency' }],
  '存在': [{ char: '存', meaning: 'save' }, { char: '在', meaning: 'at' }],
  '将近': [{ char: '将', meaning: 'will' }, { char: '近', meaning: 'near' }],
  '任务': [{ char: '任', meaning: 'appoint' }, { char: '务', meaning: 'affairs' }],
  '产生': [{ char: '产', meaning: 'produce' }, { char: '生', meaning: 'life' }],
  '人才': [{ char: '人', meaning: 'person' }, { char: '才', meaning: 'only then' }],
  '反对': [{ char: '反', meaning: 'opposite' }, { char: '对', meaning: 'right' }],
  '人群': [{ char: '人', meaning: 'person' }, { char: '群', meaning: 'group' }],
  '全面': [{ char: '全', meaning: 'all' }, { char: '面', meaning: 'face' }],
  '课程': [{ char: '课', meaning: 'lesson' }, { char: '程', meaning: 'process' }],
  '人生': [{ char: '人', meaning: 'person' }, { char: '生', meaning: 'life' }],
  '全场': [{ char: '全', meaning: 'all' }, { char: '场', meaning: 'field' }],
  '人工': [{ char: '人', meaning: 'person' }, { char: '工', meaning: 'work' }],
  '感情': [{ char: '感', meaning: 'feel' }, { char: '情', meaning: 'feeling' }],
  '错误': [{ char: '错', meaning: 'wrong' }, { char: '误', meaning: 'mistake' }],
  '感受': [{ char: '感', meaning: 'feel' }, { char: '受', meaning: 'receive' }],
  '批评': [{ char: '批', meaning: 'criticize' }, { char: '评', meaning: 'comment' }],
  '电台': [{ char: '电', meaning: 'electric' }, { char: '台', meaning: 'platform' }],
  '感冒': [{ char: '感', meaning: 'feel' }, { char: '冒', meaning: 'risk' }],
  '批准': [{ char: '批', meaning: 'criticize' }, { char: '准', meaning: 'accurate' }],
  '电子邮件': [{ char: '电', meaning: 'electric' }, { char: '子', meaning: 'child' }, { char: '邮', meaning: 'mail' }, { char: '件', meaning: 'item' }],
  '北部': [{ char: '北', meaning: 'north' }, { char: '部', meaning: 'part' }],
  '体会': [{ char: '体', meaning: 'body' }, { char: '会', meaning: 'can' }],
  '普遍': [{ char: '普', meaning: 'common' }, { char: '遍', meaning: 'times' }],
  '父母': [{ char: '父', meaning: 'father' }, { char: '母', meaning: 'mother' }],
  '前后': [{ char: '前', meaning: 'front' }, { char: '后', meaning: 'after' }],
  '美术': [{ char: '美', meaning: 'beautiful' }, { char: '术', meaning: 'skill' }],
  '坚决': [{ char: '坚', meaning: 'firm' }, { char: '决', meaning: 'decide' }],
  '试题': [{ char: '试', meaning: 'try' }, { char: '题', meaning: 'topic' }],
  '整体': [{ char: '整', meaning: 'whole' }, { char: '体', meaning: 'body' }],
  '报告': [{ char: '报', meaning: 'newspaper' }, { char: '告', meaning: 'tell' }],
  '世界': [{ char: '世', meaning: 'world' }, { char: '界', meaning: 'boundary' }],
  '优点': [{ char: '优', meaning: 'excellent' }, { char: '点', meaning: 'point' }],
  '完美': [{ char: '完', meaning: 'finish' }, { char: '美', meaning: 'beautiful' }],
  '不光': [{ char: '不', meaning: 'not' }, { char: '光', meaning: 'light' }],
  '老头儿': [{ char: '老', meaning: 'old' }, { char: '头', meaning: 'head' }, { char: '儿', meaning: '(suffix)' }],
  '价格': [{ char: '价', meaning: 'price' }, { char: '格', meaning: 'grid' }],
  '增加': [{ char: '增', meaning: 'increase' }, { char: '加', meaning: 'add' }],
  '经验': [{ char: '经', meaning: 'pass' }, { char: '验', meaning: 'test' }],
  '事实': [{ char: '事', meaning: 'matter' }, { char: '实', meaning: 'real' }],
  '衬衫': [{ char: '衬', meaning: 'lining' }, { char: '衫', meaning: 'shirt' }],
  '志愿': [{ char: '志', meaning: 'aspire' }, { char: '愿', meaning: 'wish' }],
  '电视剧': [{ char: '电', meaning: 'electric' }, { char: '视', meaning: 'view' }, { char: '剧', meaning: 'drama' }],
  '开业': [{ char: '开', meaning: 'open' }, { char: '业', meaning: 'business' }],
  '形成': [{ char: '形', meaning: 'shape' }, { char: '成', meaning: 'finish' }],
  '认出': [{ char: '认', meaning: 'recognize' }, { char: '出', meaning: 'out' }],
  '紧急': [{ char: '紧', meaning: 'urgent' }, { char: '急', meaning: 'urgent' }],
  '保护': [{ char: '保', meaning: 'protect' }, { char: '护', meaning: 'guard' }],
  '指出': [{ char: '指', meaning: 'point at' }, { char: '出', meaning: 'out' }],
  '推动': [{ char: '推', meaning: 'push' }, { char: '动', meaning: 'move' }],
  '创造': [{ char: '创', meaning: 'create' }, { char: '造', meaning: 'make' }],
  '进步': [{ char: '进', meaning: 'enter' }, { char: '步', meaning: 'step' }],
};


/* OLD INLINE DATA REMOVED — see src/hsk-vocabulary.json (generated by scripts/convert-hsk-vocab.mjs) */
// Expanded enemy dialogues with realistic modern Chinese expressions
const ENEMY_DIALOGUES = [
  // ===== CHALLENGES & CONFRONTATION (1-30) =====
  {hanzi:'你是谁？',pinyin:'Nǐ shì shéi?',english:'Who are you?'},
  {hanzi:'走开！',pinyin:'Zǒu kāi!',english:'Go away!'},
  {hanzi:'站住！',pinyin:'Zhàn zhù!',english:'Stop right there!'},
  {hanzi:'过来！',pinyin:'Guò lái!',english:'Come here!'},
  {hanzi:'别跑！',pinyin:'Bié pǎo!',english:"Don't run!"},
  {hanzi:'你敢！',pinyin:'Nǐ gǎn!',english:'How dare you!'},
  {hanzi:'回来！',pinyin:'Huí lái!',english:'Come back!'},
  {hanzi:'让开！',pinyin:'Ràng kāi!',english:'Out of my way!'},
  {hanzi:'闪开！',pinyin:'Shǎn kāi!',english:'Move aside!'},
  {hanzi:'你要去哪？',pinyin:'Nǐ yào qù nǎ?',english:'Where are you going?'},
  {hanzi:'给我站住！',pinyin:'Gěi wǒ zhàn zhù!',english:'Stop right there!'},
  {hanzi:'跑不掉的！',pinyin:'Pǎo bù diào de!',english:"You can't escape!"},
  {hanzi:'我找到你了！',pinyin:'Wǒ zhǎo dào nǐ le!',english:'I found you!'},
  {hanzi:'你跑不了！',pinyin:'Nǐ pǎo bù liǎo!',english:"You can't run!"},
  {hanzi:'出来！',pinyin:'Chū lái!',english:'Come out!'},
  {hanzi:'别躲了！',pinyin:'Bié duǒ le!',english:'Stop hiding!'},
  {hanzi:'抓住他！',pinyin:'Zhuā zhù tā!',english:'Catch him!'},
  {hanzi:'拦住他！',pinyin:'Lán zhù tā!',english:'Block him!'},
  {hanzi:'包围他！',pinyin:'Bāowéi tā!',english:'Surround him!'},
  {hanzi:'别让他跑了！',pinyin:'Bié ràng tā pǎo le!',english:"Don't let him escape!"},
  {hanzi:'你胆子真大！',pinyin:'Nǐ dǎnzi zhēn dà!',english:'You have some nerve!'},
  {hanzi:'竟敢来这里！',pinyin:'Jìng gǎn lái zhèlǐ!',english:'How dare you come here!'},
  {hanzi:'你活腻了！',pinyin:'Nǐ huó nì le!',english:'Tired of living?'},
  {hanzi:'自投罗网！',pinyin:'Zì tóu luówǎng!',english:'Walking into the trap!'},
  {hanzi:'找上门来了？',pinyin:'Zhǎo shàng mén lái le?',english:'Coming to my door?'},
  {hanzi:'你来得正好！',pinyin:'Nǐ lái de zhèng hǎo!',english:'Perfect timing!'},
  {hanzi:'就等你了！',pinyin:'Jiù děng nǐ le!',english:'Just waiting for you!'},
  {hanzi:'送上门来了！',pinyin:'Sòng shàng mén lái le!',english:'Delivered yourself!'},
  {hanzi:'正好练练手！',pinyin:'Zhèng hǎo liàn liàn shǒu!',english:'Good time to practice!'},
  {hanzi:'来者不善！',pinyin:'Lái zhě bú shàn!',english:'Here with bad intentions!'},

  // ===== THREATS & WARNINGS (31-65) =====
  {hanzi:'小心点！',pinyin:'Xiǎoxīn diǎn!',english:'Be careful!'},
  {hanzi:'你完了！',pinyin:'Nǐ wán le!',english:"You're done!"},
  {hanzi:'你找死！',pinyin:'Nǐ zhǎo sǐ!',english:"You're asking for it!"},
  {hanzi:'我会让你后悔！',pinyin:'Wǒ huì ràng nǐ hòuhuǐ!',english:"I'll make you regret it!"},
  {hanzi:'你死定了！',pinyin:'Nǐ sǐ dìng le!',english:"You're dead!"},
  {hanzi:'你会付出代价！',pinyin:'Nǐ huì fùchū dàijià!',english:"You'll pay the price!"},
  {hanzi:'我不会手下留情！',pinyin:'Wǒ bú huì shǒu xià liú qíng!',english:"I won't show mercy!"},
  {hanzi:'你惹错人了！',pinyin:'Nǐ rě cuò rén le!',english:'You messed with the wrong person!'},
  {hanzi:'这次饶不了你！',pinyin:'Zhè cì ráo bù liǎo nǐ!',english:"Can't spare you this time!"},
  {hanzi:'我要教训你！',pinyin:'Wǒ yào jiàoxun nǐ!',english:"I'll teach you a lesson!"},
  {hanzi:'后果自负！',pinyin:'Hòuguǒ zìfù!',english:'Face the consequences!'},
  {hanzi:'别逼我动手！',pinyin:'Bié bī wǒ dòng shǒu!',english:"Don't force my hand!"},
  {hanzi:'我的耐心有限！',pinyin:'Wǒ de nàixīn yǒuxiàn!',english:'My patience is limited!'},
  {hanzi:'最后的警告！',pinyin:'Zuìhòu de jǐnggào!',english:'Final warning!'},
  {hanzi:'你没有退路了！',pinyin:'Nǐ méiyǒu tuìlù le!',english:'No way out for you!'},
  {hanzi:'今天是你的末日！',pinyin:'Jīntiān shì nǐ de mòrì!',english:'Today is your last day!'},
  {hanzi:'你逃不出我的手心！',pinyin:'Nǐ táo bù chū wǒ de shǒuxīn!',english:"You can't escape my grasp!"},
  {hanzi:'我说到做到！',pinyin:'Wǒ shuō dào zuò dào!',english:'I keep my word!'},
  {hanzi:'别怪我不客气！',pinyin:'Bié guài wǒ bú kèqi!',english:"Don't blame me for being rude!"},
  {hanzi:'你会后悔的！',pinyin:'Nǐ huì hòuhuǐ de!',english:"You'll regret this!"},
  {hanzi:'我可不是开玩笑！',pinyin:'Wǒ kě bú shì kāi wánxiào!',english:"I'm not joking!"},
  {hanzi:'这是你最后的机会！',pinyin:'Zhè shì nǐ zuìhòu de jīhuì!',english:'This is your last chance!'},
  {hanzi:'准备好了吗？',pinyin:'Zhǔnbèi hǎo le ma?',english:'Are you ready?'},
  {hanzi:'你还不知道我的厉害！',pinyin:'Nǐ hái bù zhīdào wǒ de lìhai!',english:"You don't know my power!"},
  {hanzi:'别太嚣张！',pinyin:'Bié tài xiāozhāng!',english:"Don't be so arrogant!"},
  {hanzi:'你太天真了！',pinyin:'Nǐ tài tiānzhēn le!',english:"You're too naive!"},
  {hanzi:'你以为你赢了？',pinyin:'Nǐ yǐwéi nǐ yíng le?',english:'You think you won?'},
  {hanzi:'一切才刚开始！',pinyin:'Yíqiè cái gāng kāishǐ!',english:"It's just beginning!"},
  {hanzi:'好戏还在后面！',pinyin:'Hǎo xì hái zài hòumiàn!',english:'The best is yet to come!'},
  {hanzi:'走着瞧吧！',pinyin:'Zǒu zhe qiáo ba!',english:"We'll see about that!"},
  {hanzi:'你会为此付出代价！',pinyin:'Nǐ huì wèi cǐ fùchū dàijià!',english:"You'll pay for this!"},
  {hanzi:'大难临头了！',pinyin:'Dà nàn lín tóu le!',english:'Disaster is upon you!'},
  {hanzi:'你跑不掉！',pinyin:'Nǐ pǎo bù diào!',english:"You can't get away!"},
  {hanzi:'死路一条！',pinyin:'Sǐ lù yī tiáo!',english:'A dead end!'},
  {hanzi:'这里就是你的坟墓！',pinyin:'Zhèlǐ jiù shì nǐ de fénmù!',english:'This will be your grave!'},

  // ===== TAUNTS & INSULTS (66-105) =====
  {hanzi:'笨蛋！',pinyin:'Bèndàn!',english:'Fool!'},
  {hanzi:'废物！',pinyin:'Fèiwù!',english:'Useless!'},
  {hanzi:'太弱了！',pinyin:'Tài ruò le!',english:'Too weak!'},
  {hanzi:'就这？',pinyin:'Jiù zhè?',english:'Just this?'},
  {hanzi:'不自量力！',pinyin:'Bù zì liàng lì!',english:'You overestimate yourself!'},
  {hanzi:'太慢了！',pinyin:'Tài màn le!',english:'Too slow!'},
  {hanzi:'就这点本事？',pinyin:'Jiù zhè diǎn běnshi?',english:'Is that all you got?'},
  {hanzi:'真没用！',pinyin:'Zhēn méi yòng!',english:'Truly useless!'},
  {hanzi:'你太差了！',pinyin:'Nǐ tài chà le!',english:"You're terrible!"},
  {hanzi:'不过如此！',pinyin:'Bùguò rúcǐ!',english:'Nothing special!'},
  {hanzi:'小菜一碟！',pinyin:'Xiǎo cài yī dié!',english:'A piece of cake!'},
  {hanzi:'你不是我的对手！',pinyin:'Nǐ bú shì wǒ de duìshǒu!',english:"You're no match for me!"},
  {hanzi:'我都不用认真！',pinyin:'Wǒ dōu bú yòng rènzhēn!',english:"I don't even need to try!"},
  {hanzi:'太可笑了！',pinyin:'Tài kěxiào le!',english:'How laughable!'},
  {hanzi:'白费力气！',pinyin:'Bái fèi lìqi!',english:'Wasted effort!'},
  {hanzi:'你还差得远呢！',pinyin:'Nǐ hái chà de yuǎn ne!',english:"You're still far off!"},
  {hanzi:'手下败将！',pinyin:'Shǒu xià bài jiàng!',english:'My defeated foe!'},
  {hanzi:'螳臂当车！',pinyin:'Táng bì dāng chē!',english:'A mantis against a chariot!'},
  {hanzi:'蚍蜉撼大树！',pinyin:'Pí fú hàn dà shù!',english:'An ant shaking a tree!'},
  {hanzi:'你以为你行？',pinyin:'Nǐ yǐwéi nǐ xíng?',english:'You think you can?'},
  {hanzi:'真是笑话！',pinyin:'Zhēn shì xiàohua!',english:'What a joke!'},
  {hanzi:'你就是个笑话！',pinyin:'Nǐ jiù shì gè xiàohua!',english:'You are a joke!'},
  {hanzi:'也不看看自己几斤几两！',pinyin:'Yě bú kàn kàn zìjǐ jǐ jīn jǐ liǎng!',english:"Know your own weight!"},
  {hanzi:'有本事再来！',pinyin:'Yǒu běnshi zài lái!',english:'Try again if you dare!'},
  {hanzi:'这就是你的实力？',pinyin:'Zhè jiù shì nǐ de shílì?',english:'This is your strength?'},
  {hanzi:'还不够格！',pinyin:'Hái bú gòu gé!',english:'Not qualified!'},
  {hanzi:'差远了！',pinyin:'Chà yuǎn le!',english:'Far from it!'},
  {hanzi:'你是来搞笑的吧？',pinyin:'Nǐ shì lái gǎoxiào de ba?',english:'Are you here to be funny?'},
  {hanzi:'再练十年吧！',pinyin:'Zài liàn shí nián ba!',english:'Practice for ten more years!'},
  {hanzi:'你功夫不行！',pinyin:'Nǐ gōngfu bù xíng!',english:'Your kung fu is weak!'},
  {hanzi:'三脚猫功夫！',pinyin:'Sān jiǎo māo gōngfu!',english:'Amateur skills!'},
  {hanzi:'就你也配？',pinyin:'Jiù nǐ yě pèi?',english:'You think you deserve it?'},
  {hanzi:'真是浪费我的时间！',pinyin:'Zhēn shì làngfèi wǒ de shíjiān!',english:'What a waste of my time!'},
  {hanzi:'你还嫩着呢！',pinyin:'Nǐ hái nèn zhe ne!',english:"You're still green!"},
  {hanzi:'你的剑法不行！',pinyin:'Nǐ de jiànfǎ bù xíng!',english:'Your swordplay is lacking!'},
  {hanzi:'外强中干！',pinyin:'Wài qiáng zhōng gān!',english:'Strong outside, weak inside!'},
  {hanzi:'花拳绣腿！',pinyin:'Huā quán xiù tuǐ!',english:'Fancy but useless moves!'},
  {hanzi:'你什么都不是！',pinyin:'Nǐ shénme dōu bú shì!',english:"You're nothing!"},
  {hanzi:'空有其表！',pinyin:'Kōng yǒu qí biǎo!',english:'All looks, no substance!'},
  {hanzi:'不堪一击！',pinyin:'Bùkān yī jī!',english:'Cannot withstand one strike!'},

  // ===== MODERN SLANG & STREET TALK (106-140) =====
  {hanzi:'你行吗？',pinyin:'Nǐ xíng ma?',english:'Can you even?'},
  {hanzi:'算了吧！',pinyin:'Suàn le ba!',english:'Forget about it!'},
  {hanzi:'真的假的？',pinyin:'Zhēn de jiǎ de?',english:'For real?'},
  {hanzi:'开什么玩笑！',pinyin:'Kāi shénme wánxiào!',english:'What kind of joke is this!'},
  {hanzi:'没门儿！',pinyin:'Méi ménr!',english:'No way!'},
  {hanzi:'想得美！',pinyin:'Xiǎng de měi!',english:'In your dreams!'},
  {hanzi:'等着瞧！',pinyin:'Děng zhe qiáo!',english:'Just you wait!'},
  {hanzi:'你搞什么？',pinyin:'Nǐ gǎo shénme?',english:'What are you doing?'},
  {hanzi:'少来这套！',pinyin:'Shǎo lái zhè tào!',english:"Don't give me that!"},
  {hanzi:'你耍我呢？',pinyin:'Nǐ shuǎ wǒ ne?',english:'Are you messing with me?'},
  {hanzi:'我看你不行！',pinyin:'Wǒ kàn nǐ bù xíng!',english:"I don't think you can!"},
  {hanzi:'少废话！',pinyin:'Shǎo fèihuà!',english:'Enough talk!'},
  {hanzi:'放马过来！',pinyin:'Fàng mǎ guò lái!',english:'Bring it on!'},
  {hanzi:'谁怕谁！',pinyin:'Shéi pà shéi!',english:"Who's afraid of who!"},
  {hanzi:'有种你就来！',pinyin:'Yǒu zhǒng nǐ jiù lái!',english:'Come if you dare!'},
  {hanzi:'说大话谁不会！',pinyin:'Shuō dà huà shéi bú huì!',english:'Anyone can talk big!'},
  {hanzi:'嘴硬！',pinyin:'Zuǐ yìng!',english:'Stubborn talker!'},
  {hanzi:'我看你是不怕死！',pinyin:'Wǒ kàn nǐ shì bú pà sǐ!',english:'I see you have a death wish!'},
  {hanzi:'你疯了吧？',pinyin:'Nǐ fēng le ba?',english:'Are you crazy?'},
  {hanzi:'脑子有病！',pinyin:'Nǎozi yǒu bìng!',english:'Something wrong with your head!'},
  {hanzi:'你在做梦！',pinyin:'Nǐ zài zuò mèng!',english:"You're dreaming!"},
  {hanzi:'醒醒吧！',pinyin:'Xǐng xǐng ba!',english:'Wake up!'},
  {hanzi:'别做梦了！',pinyin:'Bié zuò mèng le!',english:'Stop dreaming!'},
  {hanzi:'看把你能的！',pinyin:'Kàn bǎ nǐ néng de!',english:'Look how cocky you are!'},
  {hanzi:'你算哪根葱？',pinyin:'Nǐ suàn nǎ gēn cōng?',english:'Who do you think you are?'},
  {hanzi:'少管闲事！',pinyin:'Shǎo guǎn xiánshì!',english:'Mind your own business!'},
  {hanzi:'多管闲事！',pinyin:'Duō guǎn xiánshì!',english:'Busybody!'},
  {hanzi:'关你什么事？',pinyin:'Guān nǐ shénme shì?',english:"What's it to you?"},
  {hanzi:'你管得着吗？',pinyin:'Nǐ guǎn de zháo ma?',english:'Is it your business?'},
  {hanzi:'别多嘴！',pinyin:'Bié duō zuǐ!',english:'Keep your mouth shut!'},
  {hanzi:'你说什么？',pinyin:'Nǐ shuō shénme?',english:'What did you say?'},
  {hanzi:'再说一遍！',pinyin:'Zài shuō yí biàn!',english:'Say it again!'},
  {hanzi:'你确定？',pinyin:'Nǐ quèdìng?',english:'Are you sure?'},
  {hanzi:'怕了吧？',pinyin:'Pà le ba?',english:'Scared now?'},
  {hanzi:'认怂了？',pinyin:'Rèn sǒng le?',english:'Chickening out?'},

  // ===== QUESTIONS & DEMANDS (141-170) =====
  {hanzi:'你想干什么？',pinyin:'Nǐ xiǎng gàn shénme?',english:'What do you want?'},
  {hanzi:'你来这里干嘛？',pinyin:'Nǐ lái zhèlǐ gàn ma?',english:'Why are you here?'},
  {hanzi:'有什么事？',pinyin:'Yǒu shénme shì?',english:'What do you want?'},
  {hanzi:'投降吧！',pinyin:'Tóuxiáng ba!',english:'Surrender!'},
  {hanzi:'放弃吧！',pinyin:'Fàngqì ba!',english:'Give up!'},
  {hanzi:'你有什么目的？',pinyin:'Nǐ yǒu shénme mùdì?',english:'What is your purpose?'},
  {hanzi:'说！你是谁派来的？',pinyin:'Shuō! Nǐ shì shéi pài lái de?',english:'Speak! Who sent you?'},
  {hanzi:'报上名来！',pinyin:'Bào shàng míng lái!',english:'State your name!'},
  {hanzi:'你为什么在这？',pinyin:'Nǐ wèishénme zài zhè?',english:'Why are you here?'},
  {hanzi:'识相的就走！',pinyin:'Shí xiàng de jiù zǒu!',english:'Leave if you know what is good for you!'},
  {hanzi:'说！还是不说？',pinyin:'Shuō! Háishi bù shuō?',english:'Talk! Or not?'},
  {hanzi:'你到底想怎样？',pinyin:'Nǐ dàodǐ xiǎng zěnyàng?',english:'What exactly do you want?'},
  {hanzi:'交出来！',pinyin:'Jiāo chūlái!',english:'Hand it over!'},
  {hanzi:'把东西留下！',pinyin:'Bǎ dōngxi liú xià!',english:'Leave your things!'},
  {hanzi:'留下买路钱！',pinyin:'Liú xià mǎi lù qián!',english:'Leave a toll!'},
  {hanzi:'此路不通！',pinyin:'Cǐ lù bù tōng!',english:'This road is closed!'},
  {hanzi:'你选哪条路？',pinyin:'Nǐ xuǎn nǎ tiáo lù?',english:'Which path do you choose?'},
  {hanzi:'要打还是要跑？',pinyin:'Yào dǎ háishi yào pǎo?',english:'Fight or flee?'},
  {hanzi:'你想好了吗？',pinyin:'Nǐ xiǎng hǎo le ma?',english:'Have you thought it through?'},
  {hanzi:'还有什么遗言？',pinyin:'Hái yǒu shénme yíyán?',english:'Any last words?'},
  {hanzi:'你有什么话要说？',pinyin:'Nǐ yǒu shénme huà yào shuō?',english:'Anything to say?'},
  {hanzi:'求饶也没用！',pinyin:'Qiú ráo yě méi yòng!',english:'Begging is useless!'},
  {hanzi:'跪下！',pinyin:'Guì xià!',english:'Kneel!'},
  {hanzi:'束手就擒吧！',pinyin:'Shù shǒu jiù qín ba!',english:'Surrender peacefully!'},
  {hanzi:'乖乖听话！',pinyin:'Guāiguāi tīng huà!',english:'Be obedient!'},
  {hanzi:'听我的命令！',pinyin:'Tīng wǒ de mìnglìng!',english:'Follow my orders!'},
  {hanzi:'你没有选择！',pinyin:'Nǐ méiyǒu xuǎnzé!',english:'You have no choice!'},
  {hanzi:'别想逃！',pinyin:'Bié xiǎng táo!',english:"Don't think about escaping!"},
  {hanzi:'这里我说了算！',pinyin:'Zhèlǐ wǒ shuō le suàn!',english:'I make the rules here!'},
  {hanzi:'听见了没有？',pinyin:'Tīng jiàn le méiyǒu?',english:'Did you hear me?'},

  // ===== TERRITORIAL & GUARDING (171-200) =====
  {hanzi:'这是我的地盘！',pinyin:'Zhè shì wǒ de dìpán!',english:'This is my turf!'},
  {hanzi:'你不能过去！',pinyin:'Nǐ bù néng guòqù!',english:'You cannot pass!'},
  {hanzi:'滚出去！',pinyin:'Gǔn chūqù!',english:'Get out!'},
  {hanzi:'这里不欢迎你！',pinyin:'Zhèlǐ bù huānyíng nǐ!',english:"You're not welcome here!"},
  {hanzi:'禁止通行！',pinyin:'Jìnzhǐ tōngxíng!',english:'No entry!'},
  {hanzi:'这里是禁区！',pinyin:'Zhèlǐ shì jìnqū!',english:'This is a restricted area!'},
  {hanzi:'不准靠近！',pinyin:'Bù zhǔn kàojìn!',english:'Do not approach!'},
  {hanzi:'退后！',pinyin:'Tuì hòu!',english:'Step back!'},
  {hanzi:'你越界了！',pinyin:'Nǐ yuè jiè le!',english:"You've crossed the line!"},
  {hanzi:'这是我们的领地！',pinyin:'Zhè shì wǒmen de lǐngdì!',english:'This is our territory!'},
  {hanzi:'此山是我开！',pinyin:'Cǐ shān shì wǒ kāi!',english:'I own this mountain!'},
  {hanzi:'此树是我栽！',pinyin:'Cǐ shù shì wǒ zāi!',english:'I planted this tree!'},
  {hanzi:'谁都不准过！',pinyin:'Shéi dōu bù zhǔn guò!',english:'No one may pass!'},
  {hanzi:'我守在这里！',pinyin:'Wǒ shǒu zài zhèlǐ!',english:'I stand guard here!'},
  {hanzi:'前面是死路！',pinyin:'Qiánmiàn shì sǐ lù!',english:'Dead end ahead!'},
  {hanzi:'你走错路了！',pinyin:'Nǐ zǒu cuò lù le!',english:'Wrong road!'},
  {hanzi:'回头是岸！',pinyin:'Huítóu shì àn!',english:'Turn back while you can!'},
  {hanzi:'苦海无边！',pinyin:'Kǔhǎi wúbiān!',english:'Endless sea of suffering!'},
  {hanzi:'你不该来的！',pinyin:'Nǐ bù gāi lái de!',english:"You shouldn't have come!"},
  {hanzi:'这里很危险！',pinyin:'Zhèlǐ hěn wēixiǎn!',english:"It's dangerous here!"},
  {hanzi:'再进一步试试！',pinyin:'Zài jìn yí bù shì shì!',english:'Take one more step, I dare you!'},
  {hanzi:'你不属于这里！',pinyin:'Nǐ bù shǔyú zhèlǐ!',english:"You don't belong here!"},
  {hanzi:'外人不准进！',pinyin:'Wàirén bù zhǔn jìn!',english:'Outsiders not allowed!'},
  {hanzi:'这不是你该来的地方！',pinyin:'Zhè bú shì nǐ gāi lái de dìfang!',english:'This is no place for you!'},
  {hanzi:'闲人免进！',pinyin:'Xián rén miǎn jìn!',english:'No trespassing!'},
  {hanzi:'一步都不许动！',pinyin:'Yí bù dōu bù xǔ dòng!',english:"Don't move an inch!"},
  {hanzi:'你已经被包围了！',pinyin:'Nǐ yǐjīng bèi bāowéi le!',english:"You're already surrounded!"},
  {hanzi:'插翅难逃！',pinyin:'Chā chì nán táo!',english:'No escape even with wings!'},
  {hanzi:'天罗地网！',pinyin:'Tiānluó dìwǎng!',english:'Inescapable net!'},
  {hanzi:'瓮中之鳖！',pinyin:'Wèng zhōng zhī biē!',english:'A turtle in a jar!'},

  // ===== BATTLE CRIES & ATTACK CALLS (201-235) =====
  {hanzi:'看招！',pinyin:'Kàn zhāo!',english:'Take this!'},
  {hanzi:'接着！',pinyin:'Jiē zhe!',english:'Catch this!'},
  {hanzi:'去死！',pinyin:'Qù sǐ!',english:'Die!'},
  {hanzi:'受死吧！',pinyin:'Shòu sǐ ba!',english:'Meet your end!'},
  {hanzi:'杀！',pinyin:'Shā!',english:'Kill!'},
  {hanzi:'冲啊！',pinyin:'Chōng a!',english:'Charge!'},
  {hanzi:'上！',pinyin:'Shàng!',english:'Attack!'},
  {hanzi:'给我上！',pinyin:'Gěi wǒ shàng!',english:'Get him!'},
  {hanzi:'全部消灭！',pinyin:'Quánbù xiāomiè!',english:'Eliminate all!'},
  {hanzi:'一个不留！',pinyin:'Yí gè bù liú!',english:'Leave none alive!'},
  {hanzi:'吃我一剑！',pinyin:'Chī wǒ yī jiàn!',english:'Eat my sword!'},
  {hanzi:'看我的！',pinyin:'Kàn wǒ de!',english:'Watch me!'},
  {hanzi:'给你厉害看看！',pinyin:'Gěi nǐ lìhai kànkan!',english:"I'll show you!"},
  {hanzi:'尝尝这个！',pinyin:'Cháng cháng zhège!',english:'Try this!'},
  {hanzi:'接我一招！',pinyin:'Jiē wǒ yī zhāo!',english:'Take my move!'},
  {hanzi:'这是我的绝招！',pinyin:'Zhè shì wǒ de juézhāo!',english:'This is my ultimate move!'},
  {hanzi:'见识一下吧！',pinyin:'Jiànshi yíxià ba!',english:'Witness this!'},
  {hanzi:'让你见识见识！',pinyin:'Ràng nǐ jiànshi jiànshi!',english:'Let me show you!'},
  {hanzi:'动手！',pinyin:'Dòng shǒu!',english:'Strike!'},
  {hanzi:'打！',pinyin:'Dǎ!',english:'Hit!'},
  {hanzi:'出招吧！',pinyin:'Chū zhāo ba!',english:'Make your move!'},
  {hanzi:'亮剑！',pinyin:'Liàng jiàn!',english:'Draw your sword!'},
  {hanzi:'拔刀吧！',pinyin:'Bá dāo ba!',english:'Draw your blade!'},
  {hanzi:'以牙还牙！',pinyin:'Yǐ yá huán yá!',english:'An eye for an eye!'},
  {hanzi:'血债血偿！',pinyin:'Xuè zhài xuè cháng!',english:'Blood for blood!'},
  {hanzi:'今日不死不休！',pinyin:'Jīnrì bù sǐ bù xiū!',english:'Fight to the death today!'},
  {hanzi:'你我决一死战！',pinyin:'Nǐ wǒ jué yī sǐ zhàn!',english:'A duel to the death!'},
  {hanzi:'拿命来！',pinyin:'Ná mìng lái!',english:'Give me your life!'},
  {hanzi:'有我在！',pinyin:'Yǒu wǒ zài!',english:'While I stand!'},
  {hanzi:'休想过去！',pinyin:'Xiū xiǎng guòqù!',english:"Don't even think about it!"},
  {hanzi:'纳命来！',pinyin:'Nà mìng lái!',english:'Your life is mine!'},
  {hanzi:'受招吧！',pinyin:'Shòu zhāo ba!',english:'Take the blow!'},
  {hanzi:'必杀！',pinyin:'Bì shā!',english:'Certain kill!'},
  {hanzi:'覆灭！',pinyin:'Fùmiè!',english:'Annihilation!'},
  {hanzi:'毁灭吧！',pinyin:'Huǐmiè ba!',english:'Be destroyed!'},

  // ===== SURPRISE & REALIZATION (236-260) =====
  {hanzi:'什么？！',pinyin:'Shénme?!',english:'What?!'},
  {hanzi:'怎么回事？',pinyin:'Zěnme huí shì?',english:'What happened?'},
  {hanzi:'不可能！',pinyin:'Bù kěnéng!',english:'Impossible!'},
  {hanzi:'原来如此！',pinyin:'Yuánlái rúcǐ!',english:"So that's how it is!"},
  {hanzi:'竟然是你！',pinyin:'Jìngrán shì nǐ!',english:'So it was you!'},
  {hanzi:'怎么可能？',pinyin:'Zěnme kěnéng?',english:'How is this possible?'},
  {hanzi:'我不信！',pinyin:'Wǒ bú xìn!',english:"I don't believe it!"},
  {hanzi:'这不是真的！',pinyin:'Zhè bú shì zhēn de!',english:"This can't be real!"},
  {hanzi:'你怎么在这？',pinyin:'Nǐ zěnme zài zhè?',english:'Why are you here?'},
  {hanzi:'有情况！',pinyin:'Yǒu qíngkuàng!',english:'Something is up!'},
  {hanzi:'有人来了！',pinyin:'Yǒu rén lái le!',english:'Someone is coming!'},
  {hanzi:'有入侵者！',pinyin:'Yǒu rùqīn zhě!',english:'There is an intruder!'},
  {hanzi:'警报！',pinyin:'Jǐngbào!',english:'Alert!'},
  {hanzi:'快看！',pinyin:'Kuài kàn!',english:'Quick, look!'},
  {hanzi:'那是什么？',pinyin:'Nà shì shénme?',english:'What is that?'},
  {hanzi:'我眼花了？',pinyin:'Wǒ yǎn huā le?',english:'Am I seeing things?'},
  {hanzi:'你怎么还活着？',pinyin:'Nǐ zěnme hái huó zhe?',english:'How are you still alive?'},
  {hanzi:'你居然没死！',pinyin:'Nǐ jūrán méi sǐ!',english:"You're not dead?!"},
  {hanzi:'你变强了！',pinyin:'Nǐ biàn qiáng le!',english:"You've gotten stronger!"},
  {hanzi:'小看你了！',pinyin:'Xiǎo kàn nǐ le!',english:'I underestimated you!'},
  {hanzi:'我大意了！',pinyin:'Wǒ dàyì le!',english:'I was careless!'},
  {hanzi:'该死！',pinyin:'Gāisǐ!',english:'Damn it!'},
  {hanzi:'可恶！',pinyin:'Kě wù!',english:'Curse you!'},
  {hanzi:'出乎意料！',pinyin:'Chū hū yìliào!',english:'Unexpected!'},
  {hanzi:'没想到！',pinyin:'Méi xiǎng dào!',english:'Did not expect this!'},

  // ===== CONFIDENCE & BRAVADO (261-290) =====
  {hanzi:'我不怕你！',pinyin:'Wǒ bú pà nǐ!',english:"I'm not afraid of you!"},
  {hanzi:'来吧！',pinyin:'Lái ba!',english:'Bring it on!'},
  {hanzi:'我等你很久了！',pinyin:'Wǒ děng nǐ hěn jiǔ le!',english:"I've been waiting for you!"},
  {hanzi:'终于来了！',pinyin:'Zhōngyú lái le!',english:'You finally came!'},
  {hanzi:'天下无敌！',pinyin:'Tiānxià wúdí!',english:'Unrivaled in the world!'},
  {hanzi:'我是最强的！',pinyin:'Wǒ shì zuì qiáng de!',english:"I'm the strongest!"},
  {hanzi:'谁能挡我？',pinyin:'Shéi néng dǎng wǒ?',english:'Who can stop me?'},
  {hanzi:'没人是我的对手！',pinyin:'Méi rén shì wǒ de duìshǒu!',english:'No one is my match!'},
  {hanzi:'我从未输过！',pinyin:'Wǒ cóng wèi shū guò!',english:"I've never lost!"},
  {hanzi:'胜利属于我！',pinyin:'Shènglì shǔyú wǒ!',english:'Victory is mine!'},
  {hanzi:'这场比武我赢定了！',pinyin:'Zhè chǎng bǐwǔ wǒ yíng dìng le!',english:"I'll definitely win this fight!"},
  {hanzi:'你不可能赢我！',pinyin:'Nǐ bù kěnéng yíng wǒ!',english:"You can't beat me!"},
  {hanzi:'我天生就是强者！',pinyin:'Wǒ tiānshēng jiù shì qiáng zhě!',english:'I was born strong!'},
  {hanzi:'实力就是一切！',pinyin:'Shílì jiù shì yíqiè!',english:'Strength is everything!'},
  {hanzi:'强者为尊！',pinyin:'Qiáng zhě wéi zūn!',english:'The strong rule!'},
  {hanzi:'弱肉强食！',pinyin:'Ruò ròu qiáng shí!',english:'Survival of the fittest!'},
  {hanzi:'我已经无敌了！',pinyin:'Wǒ yǐjīng wúdí le!',english:"I'm already invincible!"},
  {hanzi:'这就是差距！',pinyin:'Zhè jiù shì chājù!',english:'This is the gap between us!'},
  {hanzi:'你永远赢不了我！',pinyin:'Nǐ yǒngyuǎn yíng bù liǎo wǒ!',english:"You'll never beat me!"},
  {hanzi:'我立于不败之地！',pinyin:'Wǒ lì yú bú bài zhī dì!',english:'I stand undefeated!'},
  {hanzi:'看我的真正实力！',pinyin:'Kàn wǒ de zhēnzhèng shílì!',english:'See my true power!'},
  {hanzi:'这只是开胃菜！',pinyin:'Zhè zhǐ shì kāiwèi cài!',english:'This is just an appetizer!'},
  {hanzi:'我还没认真呢！',pinyin:'Wǒ hái méi rènzhēn ne!',english:"I'm not even serious yet!"},
  {hanzi:'我只用了三成功力！',pinyin:'Wǒ zhǐ yòng le sān chéng gōnglì!',english:'I only used thirty percent!'},
  {hanzi:'你逼我用全力！',pinyin:'Nǐ bī wǒ yòng quánlì!',english:'You force me to go all out!'},
  {hanzi:'这才是真正的战斗！',pinyin:'Zhè cái shì zhēnzhèng de zhàndòu!',english:'This is a real fight!'},
  {hanzi:'我的力量无穷无尽！',pinyin:'Wǒ de lìliàng wúqióng wújìn!',english:'My power is limitless!'},
  {hanzi:'战斗吧！',pinyin:'Zhàndòu ba!',english:'Let us fight!'},
  {hanzi:'来一决高下！',pinyin:'Lái yī jué gāoxià!',english:'Let us settle this!'},
  {hanzi:'有本事单挑！',pinyin:'Yǒu běnshi dāntiāo!',english:'Fight me one-on-one!'},

  // ===== CASUAL & EVERYDAY (291-300) =====
  {hanzi:'慢点！',pinyin:'Màn diǎn!',english:'Slow down!'},
  {hanzi:'快点！',pinyin:'Kuài diǎn!',english:'Hurry up!'},
  {hanzi:'等一下！',pinyin:'Děng yíxià!',english:'Wait a moment!'},
  {hanzi:'别动！',pinyin:'Bié dòng!',english:"Don't move!"},
  {hanzi:'安静！',pinyin:'Ānjìng!',english:'Quiet!'},
  {hanzi:'闭嘴！',pinyin:'Bì zuǐ!',english:'Shut up!'},
  {hanzi:'住手！',pinyin:'Zhù shǒu!',english:'Stop it!'},
  {hanzi:'够了！',pinyin:'Gòu le!',english:'Enough!'},
  {hanzi:'烦死了！',pinyin:'Fán sǐ le!',english:'So annoying!'},
  {hanzi:'走吧！',pinyin:'Zǒu ba!',english:'Let us go!'},
];

// ============================================================
// CONSTANTS
// ============================================================
// Base design resolution — height is fixed, width adapts to screen aspect ratio
const BASE_W = 800, BASE_H = 450;
const H = BASE_H;
// On mobile, widen the canvas to match the device aspect ratio so nothing stretches.
// Phones in landscape are typically ~19.5:9 = 2.17 vs desktop 16:9 = 1.78.
// We keep H=450 and compute W to fill the screen without distortion.
const _isMobileInit = typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 768);
const _screenAR = typeof window !== 'undefined' ? Math.max(window.innerWidth, window.innerHeight) / Math.min(window.innerWidth, window.innerHeight) : (16/9);
let W = _isMobileInit ? Math.round(H * _screenAR) : BASE_W;
const GROUND = 395;
const SKILL_COOLDOWN = 30; // 0.5s at 60fps

// Chinese Master divine encounter
const MASTER_ENCOUNTER = {
  HP_THRESHOLD: 3,           // player HP must be <= this (lost at least 2 HP)
  HANZI_TIMER: 480,          // ~8 seconds at 60fps per hanzi
  DESCENT_FRAMES: 240,       // 4s slow, majestic descent
  PLAYER_SHOCK_FRAME: 60,   // player says a shocked line at this frame
  MASTER_SPEECH_FRAME: 180,  // master speaks only after mostly visible
  ASCEND_FRAMES: 120,        // 2s ascend animation
  RESULT_FRAMES: 60,         // 1s result display (before potion drops)
  POTION_DROP_FRAMES: 60,    // 1s potion falling from master to player
  DRINKING_FRAMES: 90,       // 1.5s drinking animation
  FAIL_FRAMES: 60,           // 1s fail display
  // Player shock lines — first entry is reserved for the very first encounter
  SHOCK_LINES: [
    'My eyes deceive me!...',
    'What the...?!',
    'Who goes there?!',
    'Impossible!',
    'A spirit?!',
    'Am I dreaming?!',
    'This can\'t be real...',
    'A ghost!',
    'What sorcery is this?!',
    'The legends were true...',
    'By the heavens!',
    'A celestial being?!',
    'I must be seeing things...',
    'How is this possible?!',
    'An immortal?!',
    'Is this an illusion?!',
    'Master?!',
    'Who are you?!',
    'The ancient one!',
    'A divine presence...',
    'My ancestors\' tales...',
    'No way...',
    'Stay back!',
    'A sage from beyond!',
    'The heavens open?!',
    'This aura...',
    'A living legend!',
    'I can feel the qi...',
    'The wind speaks!',
    'Not again...',
    'Every time...',
    'Wh— what?!',
    'Huh?!',
  ],
};

// ============================================================
// TERRAIN HEIGHTMAP SYSTEM
// ============================================================
const HEIGHTMAP_STEP = 20; // Sample every 20 world-pixels

const generateHeightmap = (stageW, stageNum, rng) => {
  const samples = Math.ceil(stageW / HEIGHTMAP_STEP) + 1;
  const hm = new Float32Array(samples);
  // Amplitude grows with stage: gentle early, hillier later
  const amp1 = Math.min(28, 8 + stageNum * 2);   // Long rolling hills
  const amp2 = Math.min(15, 3 + stageNum * 1.2);  // Medium bumps
  const amp3 = Math.min(6, 1 + stageNum * 0.5);   // Small texture
  // Randomise phase offsets so every stage is unique
  const ph1 = rng() * Math.PI * 2, ph2 = rng() * Math.PI * 2, ph3 = rng() * Math.PI * 2;
  const freq1 = 0.003 + rng() * 0.002;  // ~200-330 px wavelength
  const freq2 = 0.008 + rng() * 0.004;  // ~80-125 px wavelength
  const freq3 = 0.02 + rng() * 0.01;    // ~30-60 px wavelength

  // Valley / peak tracking
  const valleys = [];
  const peaks = [];
  let prevY = 0;
  let prevSlope = 0;

  for (let i = 0; i < samples; i++) {
    const wx = i * HEIGHTMAP_STEP;
    let y = Math.sin(wx * freq1 + ph1) * amp1
          + Math.sin(wx * freq2 + ph2) * amp2
          + Math.sin(wx * freq3 + ph3) * amp3;
    // Flatten start zone (first 200px) and end zone (last 200px)
    if (wx < 200) y *= wx / 200;
    if (wx > stageW - 200) y *= (stageW - wx) / 200;
    hm[i] = y; // offset from GROUND (positive = lower, negative = higher)

    // Detect valleys/peaks for water placement
    if (i > 1) {
      const slope = y - prevY;
      if (prevSlope < 0 && slope >= 0 && y > 5) valleys.push({ idx: i - 1, x: (i - 1) * HEIGHTMAP_STEP, depth: y });
      if (prevSlope > 0 && slope <= 0 && y < -5) peaks.push({ idx: i - 1, x: (i - 1) * HEIGHTMAP_STEP, height: -y });
      prevSlope = slope;
    }
    prevY = y;
  }
  return { hm, valleys, peaks };
};

const getGroundY = (worldX, heightmap) => {
  if (!heightmap) return GROUND;
  const { hm } = heightmap;
  const fi = worldX / HEIGHTMAP_STEP;
  const i0 = Math.max(0, Math.min(hm.length - 2, Math.floor(fi)));
  const i1 = i0 + 1;
  const t = Math.max(0, Math.min(1, fi - i0));
  const offset = hm[i0] + (hm[i1] - hm[i0]) * t;
  return GROUND + offset;
};

// ============================================================
// ELEMENTS (for visual effects)
// ============================================================
const ELEMENTS = [
  { id: 'fire', key: '1', color: '#cc4422', glowColor: 'rgba(204,68,34,0.4)', name: '火' },
  { id: 'ice', key: '2', color: '#6699cc', glowColor: 'rgba(102,153,204,0.4)', name: '冰' },
  { id: 'lightning', key: '3', color: '#cccc44', glowColor: 'rgba(204,204,68,0.4)', name: '雷' },
  { id: 'stone', key: '4', color: '#7a6644', glowColor: 'rgba(122,102,68,0.4)', name: '石' },
];

// ============================================================
// ELEMENTAL STATUS EFFECTS
// ============================================================
const STATUS_EFFECTS = {
  burning: {
    duration: 180,      // 3 seconds
    tickInterval: 30,   // Damage every 0.5s
    damage: 0.25,       // Damage per tick
    color: '#ff6600',
    particleColor: '#ff4400',
  },
  frozen: {
    duration: 120,      // 2 seconds
    speedMult: 0.2,     // 80% slower
    color: '#aaddff',
    particleColor: '#88ccff',
  },
  stunned: {
    duration: 90,       // 1.5 seconds
    color: '#887755',
    particleColor: '#665544',
  },
  electrified: {
    duration: 150,      // 2.5 seconds
    ticInterval: 15,    // Twitch every 0.25s
    color: '#ffff00',
    particleColor: '#ffee44',
  },
};

// ============================================================
// INK BRUSH COLOR PALETTE
// ============================================================
const INK = {
  // Paper tones
  paper: '#f5e6d3',
  paperDark: '#e8dcc8',
  paperLight: '#faf3e8',

  // Ink tones (for strokes and washes)
  inkLight: 'rgba(40,40,60,0.15)',
  inkMedium: 'rgba(40,40,60,0.35)',
  inkDark: 'rgba(40,40,60,0.55)',
  inkSolid: '#1a1a2e',
  inkFaint: 'rgba(40,40,60,0.08)',

  // Traditional accents
  vermilion: '#c0392b',
  vermilionLight: '#e74c3c',
  gold: '#c9a227',
  jade: '#4a8a4a',
  indigo: '#4a4a8a',
  ochre: '#8b7355',

  // Mountain layers (far to near)
  mountainFar: 'rgba(120,140,160,0.25)',
  mountainMid1: 'rgba(100,120,140,0.35)',
  mountainMid2: 'rgba(80,100,120,0.45)',
  mountainNear: 'rgba(60,90,70,0.55)',

  // Mist/fog
  mist: 'rgba(245,230,211,0.4)',
  mistLight: 'rgba(250,243,232,0.25)',
};

// ============================================================
// STAGE LOCATION THEMES - Different Chinese landscapes
// ============================================================
const LOCATION_THEMES = [
  // Theme 0: Classic mountain landscape (guilin-style) - 3 layers, well-spaced
  {
    name: '桂林山水',
    nameEn: 'Guilin Mountains',
    skyGrad: ['#e8f4f8', '#d4e8ed', '#c0d8dd'],
    sunColor: '#ffddaa',
    mountains: [
      { color: 'rgba(100,150,170,0.2)', baseY: 150, height: 180 },
      { color: 'rgba(70,120,130,0.35)', baseY: 240, height: 130 },
      { color: 'rgba(50,100,80,0.5)', baseY: 320, height: 70 },
    ],
    features: ['bamboo', 'mist'],
    groundColor: '#6a8a5a',
    houseStyles: ['pagoda', 'bamboo_hut'],
    houseColors: { roof: '#8B0000', wall: '#d4c4a8', wood: '#4a3a2a' },
    decorations: ['bamboo_cluster', 'stone_lantern', 'lotus_pond', 'pine_tree'],
    weather: { type: 'mist', density: 0.15, color: '#FFFFFF' },
  },
  // Theme 1: Autumn forest (golden leaves) - 3 layers
  {
    name: '秋林红叶',
    nameEn: 'Autumn Forest',
    skyGrad: ['#ffeedd', '#ffddbb', '#eeccaa'],
    sunColor: '#ffaa66',
    mountains: [
      { color: 'rgba(180,140,100,0.2)', baseY: 180, height: 150 },
      { color: 'rgba(150,90,50,0.35)', baseY: 260, height: 110 },
      { color: 'rgba(120,70,30,0.5)', baseY: 330, height: 60 },
    ],
    features: ['autumn_trees', 'leaves'],
    groundColor: '#8a7050',
    houseStyles: ['farmhouse', 'barn'],
    houseColors: { roof: '#DAA520', wall: '#c4a67a', wood: '#5a4030' },
    decorations: ['maple_tree', 'fallen_leaves', 'hay_bale', 'pumpkin'],
    weather: { type: 'leaves', density: 0.25, color: '#FF8C00' },
  },
  // Theme 2: Misty lake village - 3 layers
  {
    name: '水乡古镇',
    nameEn: 'Water Town',
    skyGrad: ['#dde8ee', '#ccdde8', '#bbccdd'],
    sunColor: '#eeeedd',
    mountains: [
      { color: 'rgba(140,150,160,0.15)', baseY: 200, height: 130 },
      { color: 'rgba(110,125,140,0.3)', baseY: 280, height: 90 },
      { color: 'rgba(80,100,90,0.45)', baseY: 340, height: 50 },
    ],
    features: ['heavy_mist', 'willows'],
    groundColor: '#7a9080',
    houseStyles: ['canal_house', 'stilt_house'],
    houseColors: { roof: '#3a5a6a', wall: '#e8e0d8', wood: '#2a3a3a' },
    decorations: ['willow_tree', 'boat', 'fishing_net', 'bridge_post'],
    weather: { type: 'rain', density: 0.3, color: '#87CEEB' },
  },
  // Theme 3: Snowy peaks - 3 layers
  {
    name: '雪山圣境',
    nameEn: 'Snow Mountains',
    skyGrad: ['#e0eeff', '#d0e0f8', '#c8d8f0'],
    sunColor: '#ffffee',
    mountains: [
      { color: 'rgba(200,210,220,0.25)', baseY: 140, height: 200 },
      { color: 'rgba(170,190,205,0.4)', baseY: 240, height: 130 },
      { color: 'rgba(140,160,180,0.55)', baseY: 320, height: 70 },
    ],
    features: ['snow_peaks', 'pine_trees'],
    groundColor: '#8899aa',
    houseStyles: ['cabin', 'lodge'],
    houseColors: { roof: '#FFFFFF', wall: '#b0a090', wood: '#5a4a3a' },
    decorations: ['snow_pine', 'snowman', 'ice_rock', 'icicle'],
    weather: { type: 'snow', density: 0.4, color: '#FFFFFF' },
  },
  // Theme 4: Desert oasis (Silk Road) - 3 layers (dunes)
  {
    name: '丝路绿洲',
    nameEn: 'Silk Road Oasis',
    skyGrad: ['#f8e8d0', '#f0dcc0', '#e8d0b0'],
    sunColor: '#ffcc88',
    mountains: [
      { color: 'rgba(200,180,140,0.2)', baseY: 220, height: 110 },
      { color: 'rgba(185,155,110,0.35)', baseY: 290, height: 80 },
      { color: 'rgba(160,130,80,0.5)', baseY: 340, height: 50 },
    ],
    features: ['dunes', 'sparse_trees'],
    groundColor: '#c0a070',
    houseStyles: ['adobe', 'tent'],
    houseColors: { roof: '#DEB887', wall: '#e8d8c0', wood: '#8a7060' },
    decorations: ['cactus', 'palm_tree', 'sand_dune', 'pottery'],
    weather: { type: 'sand', density: 0.12, color: '#DEB887' },
  },
  // Theme 5: Night scene with moon - 3 layers
  {
    name: '月夜清辉',
    nameEn: 'Moonlit Night',
    skyGrad: ['#1a2a3a', '#2a3a4a', '#3a4a5a'],
    sunColor: '#eeeeff',
    isMoon: true,
    mountains: [
      { color: 'rgba(30,40,60,0.35)', baseY: 160, height: 180 },
      { color: 'rgba(22,32,52,0.5)', baseY: 260, height: 110 },
      { color: 'rgba(15,25,40,0.65)', baseY: 330, height: 60 },
    ],
    features: ['fireflies', 'silhouettes'],
    groundColor: '#2a3a2a',
    houseStyles: ['temple', 'shrine'],
    houseColors: { roof: '#2a1a3a', wall: '#3a3a4a', wood: '#1a1a2a' },
    decorations: ['cherry_blossom', 'firefly_cluster', 'moon_gate', 'incense'],
    weather: { type: 'fireflies', density: 0.2, color: '#FFFF88' },
  },
];

// Get location theme based on stage number
const getLocationTheme = (stageNum) => {
  return LOCATION_THEMES[(stageNum - 1) % LOCATION_THEMES.length];
};

// ============================================================
// INK BRUSH DRAWING PRIMITIVES
// ============================================================

// Seeded random for consistent procedural textures
const seededNoise = (x, y, seed = 0) => {
  const n = Math.sin(x * 12.9898 + y * 78.233 + seed) * 43758.5453;
  return n - Math.floor(n);
};

// Draw a brush stroke with variable width (simulates brush pressure)
const drawBrushStroke = (ctx, points, options = {}) => {
  if (points.length < 2) return;

  const {
    baseWidth = 4,
    color = INK.inkSolid,
    pressureStart = 0.3,  // Pressure at start (thin)
    pressureMid = 1.0,    // Pressure at middle (thick)
    pressureEnd = 0.2,    // Pressure at end (thin)
    wobble = 0.5,         // Random variation
    opacity = 1.0,
  } = options;

  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Draw multiple offset strokes for organic feel
  for (let pass = 0; pass < 2; pass++) {
    ctx.beginPath();

    for (let i = 0; i < points.length; i++) {
      const t = i / (points.length - 1);

      // Calculate pressure curve (starts thin, thickens, thins at end)
      let pressure;
      if (t < 0.3) {
        pressure = pressureStart + (pressureMid - pressureStart) * (t / 0.3);
      } else if (t < 0.7) {
        pressure = pressureMid;
      } else {
        pressure = pressureMid + (pressureEnd - pressureMid) * ((t - 0.7) / 0.3);
      }

      const width = baseWidth * pressure;
      const wobbleOffset = (seededNoise(i, pass, 42) - 0.5) * wobble * baseWidth;

      const p = points[i];
      const x = p.x + wobbleOffset * (pass === 0 ? 1 : -1);
      const y = p.y + wobbleOffset * 0.5;

      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        // Use quadratic curves for smoother strokes
        const prev = points[i - 1];
        const cpX = (prev.x + x) / 2 + wobbleOffset * 0.3;
        const cpY = (prev.y + y) / 2;
        ctx.quadraticCurveTo(prev.x, prev.y, cpX, cpY);
      }

      ctx.lineWidth = width;
    }

    ctx.stroke();
  }

  ctx.restore();
};

// Draw soft ink wash (like watercolor bleed)
const drawInkWash = (ctx, x, y, radius, color = INK.inkLight, irregularity = 0.3) => {
  ctx.save();

  // Create irregular edge by drawing multiple overlapping circles
  const layers = 3;
  for (let l = 0; l < layers; l++) {
    const layerRadius = radius * (1 - l * 0.15);
    const layerAlpha = 0.15 + l * 0.1;

    const grad = ctx.createRadialGradient(x, y, 0, x, y, layerRadius);
    grad.addColorStop(0, color);
    grad.addColorStop(0.6, color.replace(/[\d.]+\)$/, `${layerAlpha})`));
    grad.addColorStop(1, 'transparent');

    ctx.fillStyle = grad;
    ctx.beginPath();

    // Irregular edge
    const segments = 24;
    for (let i = 0; i <= segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      const noise = seededNoise(i, l, 123) * irregularity;
      const r = layerRadius * (1 + noise - irregularity / 2);
      const px = x + Math.cos(angle) * r;
      const py = y + Math.sin(angle) * r;

      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }

    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
};

// Draw paper texture (subtle grain)
const drawPaperTexture = (ctx, x, y, w, h, intensity = 0.03) => {
  ctx.save();

  // Base paper color
  ctx.fillStyle = INK.paper;
  ctx.fillRect(x, y, w, h);

  // Add grain using semi-transparent noise dots
  const step = 4;
  for (let px = x; px < x + w; px += step) {
    for (let py = y; py < y + h; py += step) {
      const noise = seededNoise(px * 0.1, py * 0.1, 7);
      if (noise > 0.6) {
        ctx.fillStyle = `rgba(40,40,60,${noise * intensity})`;
        ctx.fillRect(px, py, step * 0.5, step * 0.5);
      } else if (noise < 0.4) {
        ctx.fillStyle = `rgba(255,255,255,${(1 - noise) * intensity * 0.5})`;
        ctx.fillRect(px, py, step * 0.5, step * 0.5);
      }
    }
  }

  ctx.restore();
};

// Draw a calligraphy-style frame (four brush strokes as border)
const drawBrushFrame = (ctx, x, y, w, h, options = {}) => {
  const { strokeWidth = 3, color = INK.inkDark, padding = 2 } = options;

  const x1 = x - padding, y1 = y - padding;
  const x2 = x + w + padding, y2 = y + h + padding;

  // Top stroke (left to right, slightly wavy)
  drawBrushStroke(ctx, [
    { x: x1 - 4, y: y1 },
    { x: x1 + w * 0.3, y: y1 - 1 },
    { x: x1 + w * 0.7, y: y1 + 1 },
    { x: x2 + 4, y: y1 },
  ], { baseWidth: strokeWidth, color, pressureStart: 0.2, pressureEnd: 0.5 });

  // Right stroke (top to bottom)
  drawBrushStroke(ctx, [
    { x: x2, y: y1 - 2 },
    { x: x2 + 1, y: y1 + h * 0.4 },
    { x: x2 - 1, y: y1 + h * 0.7 },
    { x: x2, y: y2 + 2 },
  ], { baseWidth: strokeWidth, color, pressureStart: 0.4, pressureEnd: 0.3 });

  // Bottom stroke (right to left)
  drawBrushStroke(ctx, [
    { x: x2 + 4, y: y2 },
    { x: x1 + w * 0.6, y: y2 + 1 },
    { x: x1 + w * 0.3, y: y2 - 1 },
    { x: x1 - 4, y: y2 },
  ], { baseWidth: strokeWidth, color, pressureStart: 0.3, pressureEnd: 0.5 });

  // Left stroke (bottom to top)
  drawBrushStroke(ctx, [
    { x: x1, y: y2 + 2 },
    { x: x1 - 1, y: y1 + h * 0.6 },
    { x: x1 + 1, y: y1 + h * 0.3 },
    { x: x1, y: y1 - 2 },
  ], { baseWidth: strokeWidth, color, pressureStart: 0.4, pressureEnd: 0.2 });
};

// Draw ink outline around a path (hand-drawn look)
const drawInkOutline = (ctx, pathPoints, options = {}) => {
  const {
    color = INK.inkSolid,
    width = 2,
    wobble = 1.5,
    closed = true,
  } = options;

  if (pathPoints.length < 2) return;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();

  pathPoints.forEach((p, i) => {
    const noise = (seededNoise(i, p.x * 0.1, 99) - 0.5) * wobble;
    const x = p.x + noise;
    const y = p.y + noise * 0.7;

    if (i === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  });

  if (closed) ctx.closePath();
  ctx.stroke();

  ctx.restore();
};

// ============================================================
// PARTICLE SYSTEM
// ============================================================
class ParticlePool {
  constructor(maxSize = 500) {
    this.particles = [];
    this.maxSize = maxSize;
  }

  spawn(type, x, y, options = {}) {
    if (this.particles.length >= this.maxSize) {
      // Remove oldest particle
      this.particles.shift();
    }

    const defaults = {
      petal: { life: 300, vx: -0.3, vy: 0.5, size: 4, rotation: 0, rotSpeed: 0.02, color: '#ffb7c5', gravity: 0.01, sway: 0.02 },
      dust: { life: 180, vx: 0, vy: -0.2, size: 2, color: INK.inkFaint, fade: true },
      mist: { life: 240, vx: -0.1, vy: 0, size: 30, color: INK.mist, fade: true },
      ember: { life: 60, vx: 0, vy: -2, size: 3, color: '#ff6600', gravity: -0.05, fade: true },
      frost: { life: 45, vx: 0, vy: 0.5, size: 3, color: '#aaddff', fade: true },
      spark: { life: 20, vx: 0, vy: 0, size: 2, color: '#ffff88', fade: true },
      debris: { life: 40, vx: 0, vy: 0, size: 4, color: INK.ochre, gravity: 0.3, fade: true },
      ink_splash: { life: 30, vx: 0, vy: 0, size: 6, color: INK.inkDark, gravity: 0.2, fade: true },
      // Dragon Ball style explosion particles
      explosion_ring: { life: 20, vx: 0, vy: 0, size: 10, color: '#fff', fade: true },
      explosion_spark: { life: 25, vx: 0, vy: 0, size: 4, color: '#ffff00', gravity: 0.1, fade: true },
      explosion_core: { life: 15, vx: 0, vy: 0, size: 20, color: '#fff', fade: true },
    };

    const def = defaults[type] || defaults.dust;
    const p = {
      type,
      x,
      y,
      vx: options.vx ?? def.vx + (Math.random() - 0.5) * 0.5,
      vy: options.vy ?? def.vy + (Math.random() - 0.5) * 0.5,
      life: def.life,
      maxLife: def.life,
      size: options.size ?? def.size,
      color: options.color ?? def.color,
      rotation: def.rotation ?? 0,
      rotSpeed: def.rotSpeed ?? 0,
      gravity: def.gravity ?? 0,
      sway: def.sway ?? 0,
      fade: def.fade ?? false,
      phase: Math.random() * Math.PI * 2,
    };

    this.particles.push(p);
  }

  update() {
    this.particles = this.particles.filter(p => {
      p.life--;
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity;
      p.rotation += p.rotSpeed;

      // Sway effect for petals
      if (p.sway) {
        p.x += Math.sin(p.life * 0.05 + p.phase) * p.sway;
      }

      return p.life > 0;
    });
  }

  render(ctx, camX = 0) {
    this.particles.forEach(p => {
      // When camX is 0, we're drawing in world coords on a translated canvas
      // Skip culling since canvas translation handles visibility
      const screenX = p.x - camX;

      ctx.save();

      const alpha = p.fade ? (p.life / p.maxLife) : 1;
      ctx.globalAlpha = alpha;

      if (p.type === 'petal') {
        // Cherry blossom petal
        ctx.translate(screenX, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.6, 0, 0, Math.PI * 2);
        ctx.fill();
        // Petal detail
        ctx.fillStyle = '#ff9eb5';
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 0.5, p.size * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'mist') {
        // Soft mist blob
        drawInkWash(ctx, screenX, p.y, p.size, p.color, 0.2);
      } else if (p.type === 'ink_splash') {
        // Ink splash droplet
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(screenX, p.y, p.size * (0.5 + Math.random() * 0.5), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'explosion_ring') {
        // Dragon Ball style expanding ring
        const progress = 1 - (p.life / p.maxLife);
        const ringSize = p.size * (1 + progress * 4);
        const ringWidth = 3 * (1 - progress);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = ringWidth;
        ctx.beginPath();
        ctx.arc(screenX, p.y, ringSize, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.type === 'explosion_core') {
        // Bright core flash
        const progress = 1 - (p.life / p.maxLife);
        const coreSize = p.size * (1 - progress * 0.5);
        // White hot center
        const gradient = ctx.createRadialGradient(screenX, p.y, 0, screenX, p.y, coreSize);
        gradient.addColorStop(0, '#ffffff');
        gradient.addColorStop(0.3, p.color);
        gradient.addColorStop(1, 'transparent');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(screenX, p.y, coreSize, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'explosion_spark') {
        // Radiating spark lines
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2;
        const sparkLen = p.size * 2;
        const angle = Math.atan2(p.vy, p.vx);
        ctx.beginPath();
        ctx.moveTo(screenX, p.y);
        ctx.lineTo(screenX - Math.cos(angle) * sparkLen, p.y - Math.sin(angle) * sparkLen);
        ctx.stroke();
      } else {
        // Default circle particle
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(screenX, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    });
  }
}

// Global particle pool instance
const particles = new ParticlePool(500);

// Dragon Ball style explosion effect
const spawnExplosion = (x, y, color, size = 1) => {
  // Core flash
  particles.spawn('explosion_core', x, y, { size: 25 * size, color: color });

  // Multiple expanding rings
  for (let i = 0; i < 3; i++) {
    setTimeout(() => {
      particles.spawn('explosion_ring', x, y, { size: (15 + i * 8) * size, color: color });
    }, i * 30);
  }

  // Radiating sparks
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    const speed = 4 + Math.random() * 3;
    particles.spawn('explosion_spark', x, y, {
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1,
      color: color,
      size: 3 + Math.random() * 2,
    });
  }

  // Secondary particles
  for (let i = 0; i < 8; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 2 + Math.random() * 2;
    particles.spawn('ember', x, y, {
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 2,
      color: color,
    });
  }
};

// ============================================================
// SCREEN SHAKE & HITSTOP
// ============================================================
class ScreenShake {
  constructor() {
    this.intensity = 0;
    this.duration = 0;
    this.maxDuration = 0;
    this.enabled = true;
  }

  add(intensity, duration) {
    if (!this.enabled) return;
    this.intensity = Math.max(this.intensity, intensity);
    this.duration = Math.max(this.duration, duration);
    this.maxDuration = this.duration;
  }

  update() {
    if (this.duration > 0) {
      this.duration--;
    } else {
      this.intensity = 0;
    }
  }

  getOffset() {
    if (this.duration <= 0) return { x: 0, y: 0 };
    const decay = this.duration / this.maxDuration;
    const shake = this.intensity * decay;
    return {
      x: (Math.random() - 0.5) * shake * 2,
      y: (Math.random() - 0.5) * shake * 2,
    };
  }
}

class HitstopManager {
  constructor() {
    this.frames = 0;
  }

  trigger(frames) {
    this.frames = Math.max(this.frames, frames);
  }

  update() {
    if (this.frames > 0) this.frames--;
    return this.frames > 0;
  }

  isActive() {
    return this.frames > 0;
  }
}

// ============================================================
// CAMERA MANAGER — smooth follow + zoom effects
// ============================================================
class CameraManager {
  constructor() {
    this.x = 0;
    this.zoom = 1;
    this.targetZoom = 1;
    this.zoomSpeed = 0.04;
    this.baseLerp = 0.08;
    this.focusX = null;
    this.focusY = null;
    this.focusTimer = 0;
    this.focusLerp = 0.15;
  }

  setZoom(target, speed = 0.04) {
    this.targetZoom = target;
    this.zoomSpeed = speed;
  }

  focusOn(x, y, zoom, duration, speed = 0.06) {
    this.focusX = x;
    this.focusY = y;
    this.targetZoom = zoom;
    this.zoomSpeed = speed;
    this.focusTimer = duration;
  }

  update(playerX, stageW, canvasW) {
    if (this.focusTimer > 0) {
      this.focusTimer--;
      if (this.focusTimer <= 0) {
        this.focusX = null;
        this.focusY = null;
        this.targetZoom = 1;
      }
    }
    const useX = this.focusX ?? playerX;
    const lerp = this.focusTimer > 0 ? this.focusLerp : this.baseLerp;
    const tc = Math.max(0, Math.min(useX - canvasW / 3, stageW - canvasW));
    this.x += (tc - this.x) * lerp;

    this.zoom += (this.targetZoom - this.zoom) * this.zoomSpeed;
    if (Math.abs(this.zoom - this.targetZoom) < 0.001) this.zoom = this.targetZoom;
  }

  apply(ctx, canvasW, canvasH, shakeOffset) {
    ctx.save();
    ctx.translate(shakeOffset.x, shakeOffset.y);
    if (this.zoom !== 1) {
      ctx.translate(canvasW / 2, canvasH / 2);
      ctx.scale(this.zoom, this.zoom);
      ctx.translate(-canvasW / 2, -canvasH / 2);
    }
    ctx.clearRect(-20 / this.zoom, -20 / this.zoom, canvasW / this.zoom + 40, canvasH / this.zoom + 40);
  }

  reset() {
    this.zoom = 1; this.targetZoom = 1; this.focusTimer = 0;
    this.focusX = null; this.focusY = null;
  }
}

// ============================================================
// SCREEN FADE — smooth transitions between game states
// ============================================================
const screenFade = {
  alpha: 0,
  targetAlpha: 0,
  speed: 0.04,
  color: '#000',
  callback: null,
  update() {
    if (this.alpha !== this.targetAlpha) {
      this.alpha += (this.targetAlpha - this.alpha) * this.speed;
      if (Math.abs(this.alpha - this.targetAlpha) < 0.01) {
        this.alpha = this.targetAlpha;
        if (this.callback) { const cb = this.callback; this.callback = null; cb(); }
      }
    }
  },
  draw(ctx, w, h) {
    if (this.alpha > 0.005) {
      ctx.save();
      ctx.fillStyle = this.color;
      ctx.globalAlpha = Math.min(1, this.alpha);
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
      ctx.restore();
    }
  },
  fadeIn(speed = 0.04, color = '#000', cb = null) {
    this.targetAlpha = 1; this.speed = speed; this.color = color; this.callback = cb;
  },
  fadeOut(speed = 0.04) { this.targetAlpha = 0; this.speed = speed; this.callback = null; },
  reset() { this.alpha = 0; this.targetAlpha = 0; this.callback = null; },
};

// Global instances
const screenShake = new ScreenShake();
const hitstop = new HitstopManager();
const camera = new CameraManager();
let _slowMoEnabled = true; // Toggled by settings

// Auto-fullscreen: request on first meaningful button press
const tryFullscreen = () => {
  if (document.fullscreenElement) return;
  const el = document.documentElement;
  (el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen)?.call(el)?.catch(() => {});
};

// ============================================================
// AUDIO — single pooled AudioContext
// ============================================================
let _audioCtx = null;
const getAudioCtx = () => {
  if (!_audioCtx) {
    try { _audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
  }
  if (_audioCtx && _audioCtx.state === 'suspended') _audioCtx.resume().catch(() => {});
  return _audioCtx;
};

const playSound = (t) => {
  const a = getAudioCtx();
  if (!a) return;
  try {
    const o = a.createOscillator(), g = a.createGain();
    const sfxDest = musicEngine.initialized ? musicEngine.getSfxGain() : a.destination;
    o.connect(g); g.connect(sfxDest);
    const c = a.currentTime;
    if (t === 'jump') { o.type='sine'; o.frequency.setValueAtTime(350,c); o.frequency.exponentialRampToValueAtTime(600,c+.15); g.gain.setValueAtTime(.18,c); g.gain.exponentialRampToValueAtTime(.001,c+.15); o.start(c); o.stop(c+.15); }
    else if (t === 'collect') { o.type='sine'; o.frequency.setValueAtTime(523,c); o.frequency.setValueAtTime(659,c+.08); o.frequency.setValueAtTime(784,c+.16); o.frequency.setValueAtTime(1047,c+.24); g.gain.setValueAtTime(.22,c); g.gain.exponentialRampToValueAtTime(.001,c+.32); o.start(c); o.stop(c+.32); }
    else if (t === 'hit') { o.type='square'; o.frequency.setValueAtTime(150,c); o.frequency.exponentialRampToValueAtTime(40,c+.15); g.gain.setValueAtTime(.15,c); g.gain.exponentialRampToValueAtTime(.001,c+.15); o.start(c); o.stop(c+.15); }
    else if (t === 'victory') { o.type='sine'; [523,659,784,1047,1319].forEach((f,i) => o.frequency.setValueAtTime(f,c+i*.12)); g.gain.setValueAtTime(.22,c); g.gain.exponentialRampToValueAtTime(.001,c+.6); o.start(c); o.stop(c+.6); }
    else if (t === 'damage') { o.type='square'; o.frequency.setValueAtTime(100,c); o.frequency.exponentialRampToValueAtTime(30,c+.25); g.gain.setValueAtTime(.18,c); g.gain.exponentialRampToValueAtTime(.001,c+.25); o.start(c); o.stop(c+.25); }
    else if (t === 'gameover') { o.type='sawtooth'; [300,250,200,150,100].forEach((f,i) => o.frequency.setValueAtTime(f,c+i*.15)); g.gain.setValueAtTime(.2,c); g.gain.exponentialRampToValueAtTime(.001,c+.75); o.start(c); o.stop(c+.75); }
    else if (t === 'skill_fire') { o.type='sawtooth'; o.frequency.setValueAtTime(400,c); o.frequency.exponentialRampToValueAtTime(200,c+.15); g.gain.setValueAtTime(.12,c); g.gain.exponentialRampToValueAtTime(.001,c+.15); o.start(c); o.stop(c+.15); }
    else if (t === 'skill_ice') { o.type='sine'; o.frequency.setValueAtTime(800,c); o.frequency.setValueAtTime(1200,c+.05); o.frequency.setValueAtTime(600,c+.1); g.gain.setValueAtTime(.1,c); g.gain.exponentialRampToValueAtTime(.001,c+.12); o.start(c); o.stop(c+.12); }
    else if (t === 'skill_lightning') { o.type='square'; o.frequency.setValueAtTime(1000,c); o.frequency.exponentialRampToValueAtTime(200,c+.08); g.gain.setValueAtTime(.08,c); g.gain.exponentialRampToValueAtTime(.001,c+.1); o.start(c); o.stop(c+.1); }
    else if (t === 'skill_stone') { o.type='triangle'; o.frequency.setValueAtTime(150,c); o.frequency.exponentialRampToValueAtTime(80,c+.2); g.gain.setValueAtTime(.15,c); g.gain.exponentialRampToValueAtTime(.001,c+.2); o.start(c); o.stop(c+.2); }
    else if (t === 'shield_break') { o.type='sawtooth'; o.frequency.setValueAtTime(600,c); o.frequency.exponentialRampToValueAtTime(100,c+.25); g.gain.setValueAtTime(.2,c); g.gain.exponentialRampToValueAtTime(.001,c+.25); o.start(c); o.stop(c+.25); }
    else if (t === 'shield_deflect') { o.type='triangle'; o.frequency.setValueAtTime(500,c); o.frequency.setValueAtTime(300,c+.05); g.gain.setValueAtTime(.1,c); g.gain.exponentialRampToValueAtTime(.001,c+.1); o.start(c); o.stop(c+.1); }
    else if (t === 'enemy_attack') { o.type='square'; o.frequency.setValueAtTime(200,c); o.frequency.exponentialRampToValueAtTime(80,c+.15); g.gain.setValueAtTime(.12,c); g.gain.exponentialRampToValueAtTime(.001,c+.15); o.start(c); o.stop(c+.15); }
    else if (t === 'kunai_throw') { o.type='sine'; o.frequency.setValueAtTime(600,c); o.frequency.exponentialRampToValueAtTime(300,c+.1); g.gain.setValueAtTime(.08,c); g.gain.exponentialRampToValueAtTime(.001,c+.1); o.start(c); o.stop(c+.1); }
  } catch (e) {}
};

// ============================================================
// CHINESE SPEECH — Pre-generated MP3 (ElevenLabs) with Web Speech API fallback
// ============================================================

// ── Audio manifest & cache for pre-generated MP3 files ──
let _audioManifest = null;
const _audioCache = new Map(); // LRU cache of HTMLAudioElement instances
const AUDIO_CACHE_MAX = 50;
const AUDIO_BASE = '/audio/';
let _currentAudio = null; // track currently playing audio for cancel
let _speechVolScale = 1.0; // synced from component's sfxVolume state

const loadAudioManifest = async () => {
  try {
    const resp = await fetch('/audio/manifest.json');
    if (resp.ok) _audioManifest = await resp.json();
  } catch (_) { /* manifest not available — will use Web Speech fallback */ }
};
if (typeof window !== 'undefined') loadAudioManifest();

const playPregenAudio = (text, category = 'words') => {
  if (!_audioManifest) return false;

  // Look up text in the relevant manifest categories
  const cats = category === 'cries' ? ['cries'] : ['words', 'sentences'];
  let audioPath = null;
  for (const cat of cats) {
    if (_audioManifest[cat]?.[text]) {
      audioPath = AUDIO_BASE + _audioManifest[cat][text];
      break;
    }
  }
  if (!audioPath) return false;

  // Stop any currently playing audio
  if (_currentAudio) {
    _currentAudio.pause();
    _currentAudio.currentTime = 0;
  }
  // Also cancel any Web Speech that might be playing
  if (window.speechSynthesis) window.speechSynthesis.cancel();

  // Get or create Audio element (LRU cache)
  let audio = _audioCache.get(audioPath);
  if (!audio) {
    audio = new Audio(audioPath);
    audio.preload = 'auto';
    // LRU eviction
    if (_audioCache.size >= AUDIO_CACHE_MAX) {
      const oldest = _audioCache.keys().next().value;
      _audioCache.delete(oldest);
    }
    _audioCache.set(audioPath, audio);
  }

  audio.currentTime = 0;
  audio.volume = _speechVolScale;
  _currentAudio = audio;
  audio.play().catch(() => {});
  return true;
};

// Preload audio for a list of vocab items (called at stage start / review open)
const preloadStageAudio = (vocabList) => {
  if (!_audioManifest) return;
  for (const v of vocabList) {
    const hanzi = typeof v === 'string' ? v : v.hanzi;
    const path = _audioManifest.words?.[hanzi];
    if (path && !_audioCache.has(AUDIO_BASE + path)) {
      const a = new Audio(AUDIO_BASE + path);
      a.preload = 'auto';
      // Don't add to LRU yet — just trigger browser fetch
    }
  }
};

// ── Web Speech API fallback (used when no pre-generated audio) ──
let _chineseVoicePool = [];
let _voicePoolReady = false;
let _voiceRotationIdx = 0;

const buildChineseVoicePool = () => {
  const voices = window.speechSynthesis.getVoices();
  const chinese = voices.filter(v => v.lang.startsWith('zh') && v.lang.includes('CN'));
  if (chinese.length === 0) {
    const anyChinese = voices.filter(v => v.lang.startsWith('zh'));
    if (anyChinese.length > 0) { _chineseVoicePool = anyChinese; return; }
    return;
  }

  const naturalKeywords = ['natural', 'premium', 'enhanced', 'neural', 'online'];
  const preferredNames = ['tingting', 'lili', 'meijia', 'sinji', 'tian-tian', 'yue'];

  const scored = chinese.map(v => {
    const nameLower = v.name.toLowerCase();
    let score = 0;
    if (naturalKeywords.some(k => nameLower.includes(k))) score += 100;
    if (preferredNames.some(k => nameLower.includes(k))) score += 50;
    if (!nameLower.includes('google')) score += 20;
    if (!v.localService) score += 5;
    return { voice: v, score };
  });

  scored.sort((a, b) => b.score - a.score);
  _chineseVoicePool = scored.map(s => s.voice);
};

if (typeof window !== 'undefined' && window.speechSynthesis) {
  const cacheVoices = () => {
    buildChineseVoicePool();
    _voicePoolReady = true;
  };
  window.speechSynthesis.addEventListener?.('voiceschanged', cacheVoices);
  cacheVoices();
}

const speakChineseFallback = (text) => {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'zh-CN';
  utterance.rate = 0.9;
  utterance.volume = _speechVolScale;

  if (!_voicePoolReady) { buildChineseVoicePool(); _voicePoolReady = true; }

  if (_chineseVoicePool.length > 0) {
    const voice = _chineseVoicePool[_voiceRotationIdx % _chineseVoicePool.length];
    utterance.voice = voice;
    utterance.pitch = 0.95 + (_voiceRotationIdx % 3) * 0.05;
    _voiceRotationIdx++;
  } else {
    utterance.pitch = 1.05;
  }

  window.speechSynthesis.speak(utterance);
};

const speakChineseMaleFallback = (text) => {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'zh-CN';
  utterance.rate = 0.75;
  utterance.pitch = 0.6;
  utterance.volume = _speechVolScale;

  if (!_voicePoolReady) { buildChineseVoicePool(); _voicePoolReady = true; }

  if (_chineseVoicePool.length > 0) {
    const maleKeywords = ['male', 'man', 'yun', 'kangkang', 'zhiyu', 'yunyang', 'yunxi', 'yunze'];
    const maleVoice = _chineseVoicePool.find(v =>
      maleKeywords.some(k => v.name.toLowerCase().includes(k))
    );
    utterance.voice = maleVoice || _chineseVoicePool[_chineseVoicePool.length - 1];
    utterance.pitch = 0.55 + Math.random() * 0.15;
    utterance.rate = 0.7 + Math.random() * 0.15;
  } else {
    utterance.pitch = 0.6;
  }

  window.speechSynthesis.speak(utterance);
};

// ── Public API — tries pre-generated MP3 first, falls back to Web Speech ──
const speakChinese = (text) => {
  if (!text) return;
  if (playPregenAudio(text, 'words')) return;
  speakChineseFallback(text);
};

const speakChineseMale = (text) => {
  if (!text) return;
  if (playPregenAudio(text, 'cries')) return;
  speakChineseMaleFallback(text);
};

// ============================================================
// PROCEDURAL MUSIC ENGINE — pentatonic melodies via Web Audio API
// ============================================================
// MP3 music track pool — multiple tracks per category for variety
const MUSIC_TRACKS = {
  // Menu / study pool (gentle ambient, looping)
  // Existing tracks use Vite asset imports (bundled into dist, never lost)
  'menu-study':   { file: musicMenuStudy,                  loop: true, pool: 'menu' },
  'menu-study-2': { file: '/audio/music/menu-study-2.mp3', loop: true, pool: 'menu' },
  'menu-study-3': { file: '/audio/music/menu-study-3.mp3', loop: true, pool: 'menu' },
  'menu-study-4': { file: '/audio/music/menu-study-4.mp3', loop: true, pool: 'menu' },
  // Gameplay pool (action, looping)
  'gameplay':   { file: musicGameplay,                   loop: true, pool: 'gameplay' },
  'gameplay-2': { file: '/audio/music/gameplay-2.mp3', loop: true, pool: 'gameplay' },
  'gameplay-3': { file: '/audio/music/gameplay-3.mp3', loop: true, pool: 'gameplay' },
  'gameplay-4': { file: '/audio/music/gameplay-4.mp3', loop: true, pool: 'gameplay' },
  'gameplay-5': { file: '/audio/music/gameplay-5.mp3', loop: true, pool: 'gameplay' },
  // Special one-shot tracks
  'gameover': { file: musicGameover,                 loop: false, pool: 'gameover' },
  'victory':  { file: '/audio/music/victory.mp3',  loop: false, pool: 'victory' },
  'master':   { file: '/audio/music/master.mp3',   loop: false, pool: 'master' },
};
// Map game states → pool name
const STATE_TO_POOL = {
  menu: 'menu', hskSelect: 'menu', intro: 'menu', skillSelect: 'menu',
  review: 'menu', vocabulary: 'menu', stats: 'menu',
  playing: 'gameplay',
  gameover: 'gameover',
};

class MusicEngine {
  constructor() {
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.initialized = false;
    this.playing = false;
    this.currentState = null;
    this.currentTheme = -1;
    this.volume = 0.5;
    this._musicVol = 0.35;
    this._sfxVol = 1.0;
    this._fadingOut = false;
    // MP3 multi-track support
    this._mp3Buffers = {};        // trackName → decoded AudioBuffer
    this._mp3Source = null;        // current AudioBufferSourceNode
    this._mp3Gain = null;          // gain node for MP3 playback
    this._mp3CurrentTrack = null;  // which track is currently playing
    this._currentPool = null;      // which pool is active ('menu', 'gameplay', etc.)
    this._lastPlayed = {};         // pool → last track name (avoid immediate repeats)
  }

  init() {
    const ctx = getAudioCtx();
    if (!ctx || this.initialized) return;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.volume;
    this.masterGain.connect(ctx.destination);

    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = this._musicVol;
    this.musicGain.connect(this.masterGain);

    this.sfxGain = ctx.createGain();
    this.sfxGain.gain.value = this._sfxVol;
    this.sfxGain.connect(this.masterGain);

    this.initialized = true;

    // Load all MP3 music tracks asynchronously (non-blocking)
    this._loadAllMp3s();
  }

  async _loadAllMp3s() {
    const ctx = getAudioCtx();
    if (!ctx) return;
    // Load all tracks in parallel
    await Promise.allSettled(
      Object.entries(MUSIC_TRACKS).map(async ([name, { file }]) => {
        try {
          const resp = await fetch(file);
          if (!resp.ok) return;
          const arrayBuf = await resp.arrayBuffer();
          this._mp3Buffers[name] = await ctx.decodeAudioData(arrayBuf);
        } catch (_) { /* track unavailable — silently skip */ }
      })
    );
    const loaded = Object.keys(this._mp3Buffers).length;
    const total = Object.keys(MUSIC_TRACKS).length;
    if (loaded === 0) console.warn('[MusicEngine] No music tracks loaded — check asset imports');
    else console.log(`[MusicEngine] Loaded ${loaded}/${total} music tracks`);
    // If play() was called before buffers finished loading, retry now
    if (this.playing && !this._mp3Source && this.currentState) {
      const pool = STATE_TO_POOL[this.currentState];
      if (pool) {
        const trackName = this._pickFromPool(pool);
        if (trackName) {
          this._playMp3(trackName);
          this._currentPool = pool;
        }
      }
    }
  }

  // Play an MP3 track by name through musicGain
  _playMp3(trackName) {
    const ctx = this._getCtx();
    const buffer = this._mp3Buffers[trackName];
    if (!ctx || !buffer) return false;
    const trackDef = MUSIC_TRACKS[trackName];
    try {
      this._stopMp3();
      this._mp3Source = ctx.createBufferSource();
      this._mp3Source.buffer = buffer;
      this._mp3Source.loop = !!trackDef?.loop;
      this._mp3Gain = ctx.createGain();
      this._mp3Gain.gain.value = 1.0;
      this._mp3Source.connect(this._mp3Gain);
      this._mp3Gain.connect(this.musicGain);
      // Looping tracks start at a random offset for variety
      const offset = trackDef?.loop ? Math.random() * buffer.duration : 0;
      this._mp3Source.start(0, offset);
      this._mp3CurrentTrack = trackName;
      return true;
    } catch (_) {
      return false;
    }
  }

  _stopMp3() {
    try { if (this._mp3Source) { this._mp3Source.stop(); this._mp3Source.disconnect(); } } catch (_) {}
    try { if (this._mp3Gain) this._mp3Gain.disconnect(); } catch (_) {}
    this._mp3Source = null;
    this._mp3Gain = null;
    this._mp3CurrentTrack = null;
  }

  _getCtx() {
    const ctx = getAudioCtx();
    if (!this.initialized && ctx) this.init();
    return ctx;
  }

  // Start playing music for a game state + theme
  play(gameState, themeIdx) {
    const ctx = this._getCtx();
    if (!ctx) return;

    this.stop();
    this.currentState = gameState;
    this.currentTheme = themeIdx;
    this.playing = true;
    this._fadingOut = false;

    // Look up which pool this game state uses, then pick a random track
    const pool = STATE_TO_POOL[gameState];
    if (pool) {
      const trackName = this._pickFromPool(pool);
      if (trackName) {
        this._playMp3(trackName);
        this._currentPool = pool;
      }
    }
    // No MP3 available for this state — silence (tracks load async)
  }

  // Play a specific named track (for master encounter, victory, etc.)
  playTrack(trackName) {
    const ctx = this._getCtx();
    if (!ctx) return;
    this.stop();
    this.playing = true;
    this._fadingOut = false;
    if (this._mp3Buffers[trackName]) {
      this._playMp3(trackName);
      this._currentPool = MUSIC_TRACKS[trackName]?.pool || null;
    }
  }

  // Pick a random track from a pool, avoiding immediate repeats
  _pickFromPool(pool) {
    const candidates = Object.entries(MUSIC_TRACKS)
      .filter(([name, t]) => t.pool === pool && this._mp3Buffers[name])
      .map(([name]) => name);
    if (candidates.length === 0) return null;
    if (candidates.length === 1) return candidates[0];
    // Avoid repeating the last track played from this pool
    const last = this._lastPlayed[pool];
    const filtered = candidates.filter(n => n !== last);
    const pick = filtered[Math.floor(Math.random() * filtered.length)] || candidates[0];
    this._lastPlayed[pool] = pick;
    return pick;
  }

  // Stop all current music
  stop() {
    this.playing = false;
    this._stopMp3();
  }

  // Crossfade to new state/theme over ~1.5s
  crossfadeTo(gameState, themeIdx) {
    // Skip if we're already playing from the same pool (e.g. menu → hskSelect)
    const newPool = STATE_TO_POOL[gameState];
    if (this._currentPool && this._currentPool === newPool && this.playing) {
      this.currentState = gameState;
      this.currentTheme = themeIdx;
      return;
    }
    if (this.currentState === gameState && this.currentTheme === themeIdx) return;
    const ctx = this._getCtx();
    if (!ctx) return;

    if (!this.playing) {
      this.play(gameState, themeIdx);
      return;
    }

    // Fade out current music over 1s, then start new track
    this._fadingOut = true;
    const now = ctx.currentTime;
    try {
      if (this.musicGain) {
        this.musicGain.gain.setValueAtTime(this.musicGain.gain.value, now);
        this.musicGain.gain.linearRampToValueAtTime(0, now + 1.0);
      }
    } catch (_) {}

    setTimeout(() => {
      this.stop();
      try {
        if (this.musicGain) this.musicGain.gain.value = this._musicVol;
      } catch (_) {}
      this.play(gameState, themeIdx);
    }, 1100);
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    try { if (this.masterGain) this.masterGain.gain.value = this.volume; } catch (_) {}
  }

  getSfxGain() {
    if (!this.initialized) this.init();
    return this.sfxGain;
  }

  setMusicVolume(v) {
    this._musicVol = Math.max(0, Math.min(1, v));
    try { if (this.musicGain) this.musicGain.gain.value = this._musicVol; } catch (_) {}
  }

  setSfxVolume(v) {
    this._sfxVol = Math.max(0, Math.min(1, v));
    try { if (this.sfxGain) this.sfxGain.gain.value = this._sfxVol; } catch (_) {}
  }

  setMuted(muted) {
    try {
      if (this.masterGain) this.masterGain.gain.value = muted ? 0 : this.volume;
    } catch (_) {}
  }
}

const musicEngine = new MusicEngine();

// ============================================================
// CHINESE SPEECH RECOGNITION (Web Speech API) - Voice Shield Breaking
// ============================================================
// Strip tone marks from pinyin for search matching
const stripTones = (pinyin) =>
  pinyin.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ü/g, 'v').toLowerCase();

let speechRecognition = null;
let lastRecognizedWord = null;
let lastRecognizedAlternatives = [];
let recognitionActive = false;
let voiceModeEnabled = false; // true while push-to-talk key/button is held
let voiceHeldSetter = null; // React state setter, assigned by component
let _handleEnemyKillRef = null; // Set by component, used by module-level spawnElementSkill
let _playerPosRef = null; // Updated each frame so draw functions can position shields toward player

// Fuzzy voice matching: checks all recognition alternatives against target hanzi
const matchesVoiceInput = (alternatives, targetHanzi) => {
  for (const spoken of alternatives) {
    if (spoken === targetHanzi) return true;
    if (spoken.includes(targetHanzi)) return true;
    if (targetHanzi.includes(spoken) && spoken.length >= 1) return true;
  }
  return false;
};

const initSpeechRecognition = () => {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    console.log('Speech Recognition not supported in this browser');
    return null;
  }

  const recognition = new SpeechRecognition();
  recognition.lang = 'zh-CN';
  recognition.continuous = false; // Single utterance per session — prevents history accumulation
  recognition.interimResults = true;
  recognition.maxAlternatives = 5;

  recognition.onresult = (event) => {
    // Only use the latest result from this session
    const last = event.results[event.results.length - 1];
    const alternatives = [];
    for (let i = 0; i < last.length; i++) {
      const transcript = last[i].transcript.trim();
      if (transcript) alternatives.push(transcript);
    }
    if (alternatives.length > 0) {
      lastRecognizedWord = alternatives[0];
      lastRecognizedAlternatives = alternatives;
    }
  };

  recognition.onerror = (event) => {
    if (event.error === 'no-speech' || event.error === 'audio-capture') {
      if (recognitionActive && voiceModeEnabled) {
        try { recognition.start(); } catch (e) {}
      }
    }
  };

  recognition.onend = () => {
    if (recognitionActive && voiceModeEnabled) {
      try { recognition.start(); } catch (e) {}
    }
  };

  return recognition;
};

const startVoiceRecognition = () => {
  if (!speechRecognition) {
    speechRecognition = initSpeechRecognition();
  }
  if (speechRecognition) {
    // Clear previous results on each new press
    lastRecognizedWord = null;
    lastRecognizedAlternatives = [];
    // Stop any existing session to get a clean start (no history)
    if (recognitionActive) {
      try { speechRecognition.abort(); } catch (_) {}
      recognitionActive = false;
    }
    try {
      speechRecognition.start();
      recognitionActive = true;
    } catch (e) {}
    voiceModeEnabled = true;
    if (voiceHeldSetter) voiceHeldSetter(true);
  }
};

const stopVoiceRecognition = () => {
  voiceModeEnabled = false;
  if (voiceHeldSetter) voiceHeldSetter(false);
  if (speechRecognition && recognitionActive) {
    try {
      speechRecognition.stop();
      recognitionActive = false;
    } catch (e) {}
  }
};

// ============================================================
// SM-2 SPACED REPETITION
// ============================================================
const newSrsCard = () => ({
  interval: 0, repetitions: 0, easeFactor: 2.5, nextReview: 0, lastSeen: 0,
});

const sm2Update = (card, quality) => {
  const c = { ...card };
  c.lastSeen = Date.now();
  if (quality < 3) {
    c.repetitions = 0; c.interval = 0; c.nextReview = Date.now();
  } else {
    if (c.repetitions === 0) c.interval = 1;
    else if (c.repetitions === 1) c.interval = 3;
    else c.interval = Math.round(c.interval * c.easeFactor);
    c.repetitions++;
    c.easeFactor = Math.max(1.3, c.easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
    c.nextReview = Date.now() + c.interval * 86400000;
  }
  return c;
};

// HSK level gating: unlock vocabulary progressively by stage
// HSK1 (497 words / 7 scrolls ≈ 71 stages) → HSK2 (748 words ≈ 107 more) → HSK3 (949 words ≈ 136 more)
const getMaxHsk = (stageNum) => stageNum <= 72 ? 1 : stageNum <= 182 ? 2 : 3;

// Resolve effective HSK filter: custom override or auto-progression
// hskLevels: null = auto, [true,true,false] = HSK1+2 only, etc.
const getEnabledHskLevels = (stageNum, hskLevels) => {
  if (hskLevels && Array.isArray(hskLevels)) {
    // Custom override — return set of enabled levels (1-indexed)
    const enabled = new Set();
    for (let i = 0; i < 3; i++) if (hskLevels[i]) enabled.add(i + 1);
    // Safety: if nothing enabled, fall back to auto
    if (enabled.size === 0) return new Set([1, 2, 3].filter(l => l <= getMaxHsk(stageNum)));
    return enabled;
  }
  // Auto: all levels up to current progression
  const maxHsk = getMaxHsk(stageNum);
  return new Set([1, 2, 3].filter(l => l <= maxHsk));
};

// Select vocabulary for SCROLLS - ALWAYS new/unseen terms for learning
// Scrolls are strictly for discovering NEW words. Review is handled by skills/shields only.
// If current HSK level is exhausted, unlock the next level early to keep feeding new content.
// Diversity filter: no two scroll words should share first character, pinyin root, or core meaning.
// hskLevels: null = auto-progression, [bool,bool,bool] = custom HSK level toggle
const selectStageHanzi = (allVocab, srsMap, stageNum, count = 5, hskLevels = null) => {
  const shuffle = arr => [...arr].sort(() => Math.random() - 0.5);
  const enabled = getEnabledHskLevels(stageNum, hskLevels);

  // Get unseen words from enabled HSK levels
  let unseen = allVocab
    .filter(v => enabled.has(v.hsk) && (!srsMap[v.id] || srsMap[v.id].lastSeen === 0));

  // If not enough unseen in enabled levels, expand to all levels (auto-unlock)
  if (unseen.length < count) {
    unseen = allVocab
      .filter(v => (!srsMap[v.id] || srsMap[v.id].lastSeen === 0));
  }

  // Prioritize lower HSK levels first, then shuffle within each level for variety
  const byLevel = new Map();
  for (const w of unseen) {
    if (!byLevel.has(w.hsk)) byLevel.set(w.hsk, []);
    byLevel.get(w.hsk).push(w);
  }
  const pool = [];
  for (const lvl of [1, 2, 3]) {
    if (byLevel.has(lvl)) pool.push(...shuffle(byLevel.get(lvl)));
  }

  // Diversity-aware selection: reject words too similar to already-picked scrolls
  const stripTones = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[0-9]/g, '').trim();
  const pRoot = s => { const p = stripTones(s); return p.length >= 2 ? p.slice(0, 2) : p; };
  const mKey = s => {
    const words = s.toLowerCase().replace(/[()]/g, '').split(/[\s,;/]+/);
    const skip = new Set(['a', 'an', 'the', 'to', 'be', 'of', 'in', 'on', 'at', 'for', 'not']);
    return words.find(w => w.length > 0 && !skip.has(w)) || words[0] || '';
  };

  const picked = [];
  const usedChar = new Set();
  const usedPinyin = new Set();
  const usedPinyinRoot = new Set();
  const usedMeaning = new Set();

  for (const v of pool) {
    if (picked.length >= count) break;
    const fc = v.hanzi[0];
    const pf = stripTones(v.pinyin);
    const pr = pRoot(v.pinyin);
    const mk = mKey(v.english);
    if (usedChar.has(fc) || usedPinyin.has(pf) || usedPinyinRoot.has(pr) || usedMeaning.has(mk)) continue;
    picked.push(v);
    usedChar.add(fc);
    usedPinyin.add(pf);
    usedPinyinRoot.add(pr);
    usedMeaning.add(mk);
  }

  // Relaxed fallback: drop pinyin-root check if we still need more words
  if (picked.length < count) {
    for (const v of pool) {
      if (picked.length >= count) break;
      if (picked.some(p => p.id === v.id)) continue;
      const fc = v.hanzi[0];
      const pf = stripTones(v.pinyin);
      const mk = mKey(v.english);
      if (usedChar.has(fc) || usedPinyin.has(pf) || usedMeaning.has(mk)) continue;
      picked.push(v);
      usedChar.add(fc);
      usedPinyin.add(pf);
      usedMeaning.add(mk);
    }
  }

  // Last resort: fill with anything unique
  if (picked.length < count) {
    for (const v of pool) {
      if (picked.length >= count) break;
      if (!picked.some(p => p.id === v.id)) picked.push(v);
    }
  }

  return shuffle(picked);
};

// Select 4 skills for the stage - ONLY from ALREADY STUDIED vocabulary (review)
// (Scrolls are for learning NEW words, skills are for REVIEWING known words)
// IMPORTANT: Never select words with identical pinyin (homophones) to avoid confusion
// Element vocab entries for the very first stage (pinyin of each element)
const ELEMENT_VOCAB = [
  { hanzi: '火', pinyin: 'huǒ', english: 'fire', hsk: 1 },
  { hanzi: '冰', pinyin: 'bīng', english: 'ice', hsk: 1 },
  { hanzi: '雷', pinyin: 'léi', english: 'lightning', hsk: 1 },
  { hanzi: '石', pinyin: 'shí', english: 'stone', hsk: 1 },
];

const selectStageSkills = (allVocab, srsMap, stageNum, hskLevels = null) => {
  const enabled = getEnabledHskLevels(stageNum, hskLevels);
  const available = allVocab.filter(v => enabled.has(v.hsk));
  // Review pool: ANY previously studied word regardless of HSK level toggle
  const studied = allVocab.filter(v => srsMap[v.id]?.lastSeen > 0);
  const shuffle = arr => [...arr].sort(() => Math.random() - 0.5);

  // Very first stage with no studied words: use element names as skills
  if (stageNum === 1 && studied.length === 0) {
    return ELEMENT_VOCAB.map((v, i) => ({
      element: ELEMENTS[i],
      vocab: v,
      key: String(i + 1),
      cooldown: 0,
    }));
  }

  // Prioritize words that are due for review (SRS-aware) and recently learned.
  // This makes skills complementary to scroll learning — reinforcing fresh vocabulary.
  const now = Date.now();
  const scored = studied.map(v => {
    const srs = srsMap[v.id];
    const interval = (srs.interval || 1) * 86400000; // days → ms
    const elapsed = now - (srs.lastSeen || 0);
    // Higher score = more urgently needs review
    // Due/overdue words score highest, recently-learned (low interval) score next
    const dueScore = elapsed >= interval ? 2 : elapsed / interval;
    const freshnessBonus = srs.interval <= 3 ? 0.5 : 0; // boost freshly learned words
    return { v, score: dueScore + freshnessBonus + Math.random() * 0.3 };
  });
  scored.sort((a, b) => b.score - a.score);
  let pool = scored.map(s => s.v);

  // If not enough studied words yet, pad with basic HSK1 words for beginners
  if (pool.length < 4) {
    const basics = available.slice(0, 30).filter(v => !pool.some(p => p.id === v.id));
    pool = [...pool, ...shuffle(basics)];
  }

  // --- Diversity-aware skill selection ---
  // Goal: pick 4 words that are distinct enough to be memorable, not confusable.
  // Reject candidates that are too similar to already-selected words:
  //  1. Same first character (哪里/哪些/哪儿 all start with 哪)
  //  2. Same pinyin root (first 2 toneless chars: na/na/na)
  //  3. Same core English meaning (where/where, which/which)
  //  4. Exact same pinyin (homophones)

  const stripTones = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[0-9]/g, '').trim();
  const pinyinRoot = s => { const p = stripTones(s); return p.length >= 2 ? p.slice(0, 2) : p; };
  // Extract core English meaning: first word, stripped of articles/prepositions
  const meaningKey = s => {
    const words = s.toLowerCase().replace(/[()]/g, '').split(/[\s,;/]+/);
    const skip = new Set(['a', 'an', 'the', 'to', 'be', 'of', 'in', 'on', 'at', 'for', 'not']);
    return words.find(w => w.length > 0 && !skip.has(w)) || words[0] || '';
  };

  const selected = [];
  const usedFirstChar = new Set();
  const usedPinyinFull = new Set();
  const usedPinyinRoot = new Set();
  const usedMeaning = new Set();

  for (const v of pool) {
    if (selected.length >= 4) break;

    const fc = v.hanzi[0];
    const pFull = stripTones(v.pinyin);
    const pRoot = pinyinRoot(v.pinyin);
    const mk = meaningKey(v.english);

    // Reject if too similar to any already-selected word
    if (usedFirstChar.has(fc)) continue;
    if (usedPinyinFull.has(pFull)) continue;
    if (usedPinyinRoot.has(pRoot)) continue;
    if (usedMeaning.has(mk)) continue;

    selected.push(v);
    usedFirstChar.add(fc);
    usedPinyinFull.add(pFull);
    usedPinyinRoot.add(pRoot);
    usedMeaning.add(mk);
  }

  // Relaxed fallback: if strict rules couldn't find 4, relax pinyin-root check
  if (selected.length < 4) {
    for (const v of pool) {
      if (selected.length >= 4) break;
      if (selected.some(s => s.id === v.id)) continue;
      const fc = v.hanzi[0];
      const pFull = stripTones(v.pinyin);
      if (usedFirstChar.has(fc)) continue;
      if (usedPinyinFull.has(pFull)) continue;
      selected.push(v);
      usedFirstChar.add(fc);
      usedPinyinFull.add(pFull);
    }
  }

  // Last resort: just fill remaining slots with anything unique
  if (selected.length < 4) {
    for (const v of pool) {
      if (selected.length >= 4) break;
      if (!selected.some(s => s.id === v.id)) selected.push(v);
    }
  }

  return selected.slice(0, 4).map((v, i) => ({
    element: ELEMENTS[i],
    vocab: v,
    key: String(i + 1),
    cooldown: 0,
  }));
};

// ============================================================
// ENEMY TYPES — 1500s Chinese wokou pirates / smugglers
// ============================================================
const ENEMY_TYPES = [
  { name:'soldier', colors:{robe:'#5a4a3a',sash:'#8b2020',skin:'#d4a574',hair:'#2a1a0a',pants:'#3a3028'}, w:36, h:44, baseHP:3 },
  { name:'spear',   colors:{robe:'#4a5a3a',sash:'#6a6a2a',skin:'#c89860',hair:'#1a1a0a',pants:'#2a3020'}, w:36, h:44, baseHP:2 },
  { name:'brute',   colors:{robe:'#6a4030',sash:'#4a2a1a',skin:'#c4905a',hair:'#3a2010',pants:'#3a2820'}, w:40, h:48, baseHP:4 },
  { name:'ninja',   colors:{robe:'#2a2a3a',sash:'#4a3050',skin:'#cca070',hair:'#1a1a1a',pants:'#1a1a28'}, w:32, h:40, baseHP:2 },
  { name:'boss',    colors:{robe:'#3a0a0a',sash:'#c8a020',skin:'#d0a070',hair:'#1a0a0a',pants:'#2a1010'}, w:46, h:54, baseHP:8 },
  { name:'swarm',   colors:{robe:'#3a5a1a',sash:'#4a6a2a',skin:'#c89860',hair:'#2a2a0a',pants:'#2a3a18'}, w:48, h:36, baseHP:1 },
  { name:'archer',  colors:{robe:'#4a4a30',sash:'#6a5a2a',skin:'#c89860',hair:'#2a1a0a',pants:'#3a3a20'}, w:34, h:42, baseHP:2 },
];

// Modular appearance parts — combined via enemy seed for visual variety
// Each enemy gets a deterministic seed at spawn → picks hat, face, beard, robe style, accessory
const WOKOU_PARTS = {
  // Hat styles: 0=conical straw, 1=bandana, 2=topknot, 3=wide-brim hat, 4=bare head, 5=hood
  hats: 6,
  // Facial hair: 0=none, 1=thin mustache, 2=goatee, 3=full beard, 4=stubble
  beards: 5,
  // Robe patterns: 0=plain, 1=cross-collar wrap, 2=patched, 3=open chest, 4=layered
  robeStyles: 5,
  // Accessories: 0=none, 1=earring, 2=scar, 3=eyepatch
  accessories: 4,
  // Alternate robe colors for variety within same type
  robeVariants: [
    ['#5a4a3a','#4a3a2a','#6a5a4a','#5a5040'], // earth browns
    ['#3a4a4a','#4a5a5a','#2a3a3a','#3a4a3a'], // sea greens
    ['#5a3a3a','#6a3030','#4a2a2a','#5a3828'], // dark reds
    ['#4a4a3a','#3a3a2a','#5a5a4a','#4a4a38'], // olive/khaki
    ['#3a3040','#4a3a4a','#2a2030','#3a3038'], // dark indigo
  ],
};

// Enemy attack configurations (forgiving: long telegraphs, generous dodge windows)
const ENEMY_ATTACKS = {
  soldier: { telegraph: 40, attack: 15, recovery: 15, range: 45,  dmg: 1,   cd: 60  },
  spear:   { telegraph: 45, attack: 12, recovery: 15, range: 60,  dmg: 1,   cd: 70  },
  brute:   { telegraph: 55, attack: 20, recovery: 20, range: 50,  dmg: 1.5, cd: 90  },
  ninja:   { telegraph: 30, attack: 8,  recovery: 12, range: 180, dmg: 1,   cd: 80, projectile: true, projSpeed: 5, projLife: 60 },
  boss:    { telegraph: 50, attack: 25, recovery: 25, range: 60,  dmg: 2,   cd: 100 },
  swarm:   { telegraph: 25, attack: 15, recovery: 10, range: 45,  dmg: 0.5, cd: 50  },
  archer:  { telegraph: 45, attack: 10, recovery: 20, range: 220, dmg: 1,   cd: 90, projectile: true, projSpeed: 5.5, projLife: 80 },
};

// ============================================================
// PROCEDURAL STAGE GENERATION
// ============================================================
const seededRandom = (seed) => {
  let s = seed;
  return () => { s = (s * 16807 + 0) % 2147483647; return (s - 1) / 2147483646; };
};

// Platform types for visual variety
const PLATFORM_TYPES = {
  wooden: { color: '#8b6914', highlight: 'rgba(255,255,255,0.2)' },
  stone: { color: '#6b6b6b', highlight: 'rgba(255,255,255,0.1)' },
  bamboo: { color: '#5a8a4a', highlight: 'rgba(255,255,255,0.15)' },
};

// Platform cluster layout templates for variety
const CLUSTER_TEMPLATES = [
  'stairs_up',    // Ascending platforms (classic)
  'stairs_down',  // Descending platforms
  'valley',       // High-low-high pattern
  'tower',        // Vertical stack
  'bridge',       // Long horizontal stretch
];

const generateStage = (stageNum) => {
  const rng = seededRandom(stageNum * 7919 + 1301);
  // Variable stage length: short early, wider range later
  const baseW = 2000 + Math.min(stageNum * 100, 1500);
  const variance = 800 + Math.min(stageNum * 50, 1000);
  const stageW = baseW + Math.floor(rng() * variance);
  const isLongStage = stageW >= 4000;

  // Generate terrain heightmap
  const heightmap = generateHeightmap(stageW, stageNum, rng);

  const platforms = [{ x: 0, y: GROUND, w: stageW, h: 60, type: 'ground' }];
  const houses = [];  // Decorative houses with walkable roofs

  // Get theme for this stage
  const theme = getLocationTheme(stageNum);
  const themeIdx = (stageNum - 1) % LOCATION_THEMES.length;

  // Generate river section (every 3rd stage starting at stage 3)
  const riverSections = [];
  if (stageNum >= 3 && stageNum % 3 === 0 && heightmap.valleys.length > 0) {
    // Pick the deepest valley for the river
    const bestValley = heightmap.valleys.reduce((a, b) => b.depth > a.depth ? b : a, heightmap.valleys[0]);
    const riverCenterX = bestValley.x;
    const riverW = 120 + Math.floor(rng() * 80); // 120-200px wide
    const startX = Math.max(250, riverCenterX - riverW / 2);
    const endX = Math.min(stageW - 250, startX + riverW);
    const bridgeW = 130 + Math.floor(rng() * 30);
    const bridgeX = startX + (endX - startX - bridgeW) / 2;
    riverSections.push({ startX, endX, bridgeX, bridgeW });
    // Add bridge as platform
    const bridgeY = getGroundY(bridgeX + bridgeW / 2, heightmap) - 2;
    platforms.push({ x: bridgeX, y: bridgeY, w: bridgeW, h: 14, type: 'wooden', isBridge: true });
  }

  // Generate puddles at minor valleys
  const puddles = [];
  for (const v of heightmap.valleys) {
    // Skip valleys used by rivers
    const inRiver = riverSections.some(r => v.x > r.startX - 30 && v.x < r.endX + 30);
    if (!inRiver && v.depth > 3 && rng() > 0.4) {
      puddles.push({ x: v.x, w: 40 + Math.floor(rng() * 40) });
    }
  }

  // Generate persistent clouds
  const clouds = [];
  const cloudCount = 4 + Math.floor(rng() * 5); // 4-8 clouds
  for (let i = 0; i < cloudCount; i++) {
    clouds.push({
      x: rng() * stageW,
      y: 30 + rng() * 100,
      w: 60 + rng() * 80,
      h: 20 + rng() * 20,
      speed: 0.15 + rng() * 0.3, // Slow parallax drift
      opacity: 0.15 + rng() * 0.2,
    });
  }

  // Generate persistent weather particles for all weather types
  const weatherParticles = [];
  if (theme.weather) {
    const wt = theme.weather.type;
    const counts = { rain: 80, snow: 50, leaves: 30, sand: 40, mist: 15, fireflies: 25 };
    const particleCount = counts[wt] || 30;
    for (let i = 0; i < particleCount; i++) {
      let vx, vy, size;
      switch (wt) {
        case 'rain':    vx = -1 - rng() * 0.5;         vy = 6 + rng() * 3;        size = 1; break;
        case 'snow':    vx = (rng() - 0.5) * 0.4;      vy = 0.5 + rng() * 0.8;    size = 2 + rng() * 2; break;
        case 'leaves':  vx = -0.5 + rng() * 0.3;       vy = 0.8 + rng() * 0.6;    size = 3 + rng() * 2; break;
        case 'sand':    vx = 1.5 + rng() * 1;          vy = -0.2 + rng() * 0.5;   size = 1 + rng() * 1.5; break;
        case 'mist':    vx = 0.1 + rng() * 0.15;       vy = (rng() - 0.5) * 0.05; size = rng(); break;
        case 'fireflies': vx = (rng() - 0.5) * 0.3;    vy = (rng() - 0.5) * 0.2;  size = 2; break;
        default:        vx = (rng() - 0.5) * 0.3;      vy = 0.5 + rng() * 0.5;    size = 2; break;
      }
      weatherParticles.push({
        x: rng() * stageW, y: wt === 'fireflies' ? 200 + rng() * 150 : (wt === 'sand' ? 200 + rng() * 180 : rng() * H),
        vx, vy, life: Math.floor(rng() * 200), maxLife: 150 + Math.floor(rng() * 100),
        size, phase: rng() * Math.PI * 2,
      });
    }
  }

  // Overlap checker — prevents platforms from being placed on top of each other
  // For moving platforms, checks the full sweep range (originX ± amplitude)
  const PAD = 20; // Minimum gap between platforms
  const overlapsExisting = (nx, ny, nw, nh, nAmp) => {
    const nLeft = (nAmp ? nx - nAmp : nx) - PAD;
    const nRight = (nAmp ? nx + nw + nAmp : nx + nw) + PAD;
    const nTop = ny - PAD;
    const nBot = ny + nh + PAD;
    for (const p of platforms) {
      if (p.type === 'ground') continue;
      const pLeft = (p.moving ? p.originX - p.amplitude : p.x) - PAD;
      const pRight = (p.moving ? p.originX + p.w + p.amplitude : p.x + p.w) + PAD;
      const pTop = p.y - PAD;
      const pBot = p.y + p.h + PAD;
      if (nLeft < pRight && nRight > pLeft && nTop < pBot && nBot > pTop) return true;
    }
    return false;
  };

  // Create vertically-varied platform clusters
  const clusterCount = 3 + Math.floor(rng() * 2);  // 3-4 clusters per stage
  const clusterSpacing = stageW / (clusterCount + 1);

  for (let c = 0; c < clusterCount; c++) {
    const clusterX = clusterSpacing * (c + 1) + Math.floor(rng() * 100 - 50);
    const clusterType = ['wooden', 'stone', 'bamboo'][Math.floor(rng() * 3)];

    // Select a cluster template for variety
    const template = CLUSTER_TEMPLATES[Math.floor(rng() * CLUSTER_TEMPLATES.length)];

    // Each cluster has 2-4 platforms at different heights
    const platInCluster = 2 + Math.floor(rng() * 3);

    // Create platforms based on template
    for (let p = 0; p < platInCluster; p++) {
      let tier, xOffset;

      switch (template) {
        case 'stairs_down':
          tier = platInCluster - 1 - p;  // Reverse: descending
          xOffset = (p - platInCluster / 2) * 80;
          break;
        case 'valley':
          // U-shape: edges high, middle low
          tier = Math.abs(p - (platInCluster - 1) / 2) < 1 ? 0 : 2;
          xOffset = (p - platInCluster / 2) * 100;
          break;
        case 'tower':
          // Vertical stack with small horizontal offset
          tier = p;
          xOffset = (p % 2) * 30 - 15;  // Alternating slight offset
          break;
        case 'bridge':
          // Long flat section
          tier = 1;  // All at same height
          xOffset = (p - platInCluster / 2) * 120;  // Wider spacing
          break;
        default:  // 'stairs_up'
          tier = p;
          xOffset = (p - platInCluster / 2) * 80;
      }

      const baseY = GROUND - 60 - tier * 55;  // Stacked vertically
      const y = baseY + Math.floor(rng() * 20 - 10);  // Slight variation
      const x = clusterX + xOffset + Math.floor(rng() * 40 - 20);
      const w = template === 'bridge' ? 100 + Math.floor(rng() * 40) : 80 + Math.floor(rng() * 60);

      const px = Math.max(100, Math.min(x, stageW - 200));
      const py = Math.max(180, y);
      if (!overlapsExisting(px, py, w, 16)) {
        platforms.push({ x: px, y: py, w, h: 16, type: clusterType, tier });
      }
    }

    // 40% chance to add a house in this cluster (use theme-specific style)
    if (rng() > 0.6 && theme.houseStyles) {
      const houseX = clusterX + Math.floor(rng() * 60 - 30);
      const houseW = 70 + Math.floor(rng() * 30);  // 70-100px wide
      const houseH = 50 + Math.floor(rng() * 30);  // 50-80px tall
      const roofH = 25 + Math.floor(rng() * 10);

      // Pick a house style from the theme
      const styleIdx = Math.floor(rng() * theme.houseStyles.length);
      const houseStyle = theme.houseStyles[styleIdx];

      const houseGroundY = getGroundY(houseX + houseW / 2, heightmap);
      houses.push({
        x: houseX,
        y: houseGroundY - houseH,
        w: houseW,
        h: houseH,
        roofH,
        style: houseStyle,
        themeIdx,  // Store theme for rendering
      });

      // Add rooftop as a platform (walkable)
      const roofPx = houseX - 10;
      const roofPy = houseGroundY - houseH - roofH + 5;
      const roofPw = houseW + 20;
      if (!overlapsExisting(roofPx, roofPy, roofPw, 12)) {
        platforms.push({ x: roofPx, y: roofPy, w: roofPw, h: 12, type: 'roof', houseIdx: houses.length - 1 });
      }
    }
  }

  // Add some floating bridge platforms between clusters
  for (let i = 0; i < clusterCount - 1; i++) {
    if (rng() > 0.5) {
      const bridgeX = clusterSpacing * (i + 1.5);
      const by = 320 + Math.floor(rng() * 40);
      const bw = 100 + Math.floor(rng() * 40);
      if (!overlapsExisting(bridgeX, by, bw, 14)) {
        platforms.push({ x: bridgeX, y: by, w: bw, h: 14, type: 'wooden', isBridge: true });
      }
    }
  }

  // ===== PROGRESSIVE PLATFORM COMPLEXITY =====
  // Stage 4+: moving platforms (horizontal oscillation)
  if (stageNum >= 4) {
    const movingCount = Math.min(3, 1 + Math.floor((stageNum - 4) / 4));
    for (let i = 0; i < movingCount; i++) {
      const mx = 300 + Math.floor(rng() * (stageW - 600));
      const my = Math.max(200, GROUND - 80 - Math.floor(rng() * 100));
      const mw = 70 + Math.floor(rng() * 30);
      const amp = 40 + Math.floor(rng() * 50);  // 40-90px amplitude
      const speed = 0.008 + rng() * 0.012;  // oscillation speed
      if (!overlapsExisting(mx, my, mw, 14, amp)) {
        platforms.push({
          x: mx, y: my, w: mw, h: 14,
          type: 'wooden', moving: true,
          originX: mx, amplitude: amp, moveSpeed: speed,
          movePhase: rng() * Math.PI * 2,
        });
      }
    }
  }

  // Stage 7+: crumbling platforms
  if (stageNum >= 7) {
    const crumbleCount = Math.min(4, 1 + Math.floor((stageNum - 7) / 3));
    for (let i = 0; i < crumbleCount; i++) {
      const cx = 200 + Math.floor(rng() * (stageW - 400));
      const cy = Math.max(200, GROUND - 50 - Math.floor(rng() * 120));
      const cw = 60 + Math.floor(rng() * 40);
      if (!overlapsExisting(cx, cy, cw, 14)) {
        platforms.push({
          x: cx, y: cy, w: cw, h: 14,
          type: 'stone', crumble: true,
          crumbleTimer: -1, shakeOffset: 0,
        });
      }
    }
  }

  // Stage 10+: one-way platforms (can jump through from below)
  if (stageNum >= 10) {
    const oneWayCount = Math.min(4, 1 + Math.floor((stageNum - 10) / 4));
    for (let i = 0; i < oneWayCount; i++) {
      const ox = 200 + Math.floor(rng() * (stageW - 400));
      const oy = Math.max(210, GROUND - 70 - Math.floor(rng() * 100));
      const ow = 70 + Math.floor(rng() * 40);
      if (!overlapsExisting(ox, oy, ow, 10)) {
        platforms.push({ x: ox, y: oy, w: ow, h: 10, type: 'bamboo', oneWay: true });
      }
    }
  }

  // Stage 15+: higher vertical reach — extra elevated platforms
  if (stageNum >= 15) {
    const highCount = 1 + Math.floor((stageNum - 15) / 5);
    for (let i = 0; i < Math.min(3, highCount); i++) {
      const hx = 300 + Math.floor(rng() * (stageW - 600));
      const hy = 150 + Math.floor(rng() * 40);
      const hw = 60 + Math.floor(rng() * 30);
      if (!overlapsExisting(hx, hy, hw, 14)) {
        platforms.push({ x: hx, y: hy, w: hw, h: 14, type: ['wooden', 'stone', 'bamboo'][Math.floor(rng() * 3)] });
      }
    }
  }

  const sortedPlats = platforms.slice(1).sort((a, b) => a.x - b.x);

  const scrollsPerStage = 4 + Math.floor(rng() * 3); // 4, 5, or 6 scrolls
  const scrollPositions = [];
  const scrollSpacing = stageW / (scrollsPerStage + 1);
  const scrollH = 38; // Must match the scroll height in drawScroll
  for (let i = 0; i < scrollsPerStage; i++) {
    const baseX = scrollSpacing * (i + 1);
    const scrollX = baseX + Math.floor(rng() * 80 - 40);
    const clampedX = Math.max(350, Math.min(scrollX, stageW - 100));

    // Find the best surface to place this scroll on
    // Priority: 1) Platform the scroll is directly above, 2) Ground
    let py = getGroundY(clampedX, heightmap) - scrollH; // Default: sit on ground (follows terrain)

    // Check if scroll is positioned above a platform (within platform width)
    const platformBelow = sortedPlats.find(p =>
      clampedX >= p.x - 10 && clampedX <= p.x + p.w + 10 && p.y < GROUND
    );

    if (platformBelow && rng() > 0.3) {
      // Place scroll on top of platform (scroll bottom touches platform top)
      py = platformBelow.y - scrollH;
    }

    scrollPositions.push({ x: clampedX, py });
  }

  // Enemy count scales with stage width + slight stage progression bonus
  const baseDensity = stageW / 280;
  const stageBonus = Math.min(stageNum * 0.5, 6);
  const enemyCount = Math.max(5, Math.min(24, Math.floor(baseDensity + stageBonus)));
  const enemySpacing = stageW / (enemyCount + 1);
  const enemies = [];

  // Helper to check if position is too close to any scroll
  const MIN_SCROLL_DISTANCE = 80;  // Minimum distance from scroll center
  const isTooCloseToScroll = (ex) => {
    return scrollPositions.some(scroll => Math.abs(ex - scroll.x) < MIN_SCROLL_DISTANCE);
  };

  const PLAYER_START_X = 60;
  const MIN_PLAYER_DISTANCE = 500; // Breathing room — no enemy within 500px of player start

  for (let i = 0; i < enemyCount; i++) {
    const baseX = enemySpacing * (i + 1);
    let x = baseX + Math.floor(rng() * 60 - 30);

    // Ensure minimum distance from player start position
    if (x < PLAYER_START_X + MIN_PLAYER_DISTANCE) {
      x = PLAYER_START_X + MIN_PLAYER_DISTANCE + Math.floor(rng() * 60);
    }

    // Adjust position if too close to a scroll (try up to 5 times)
    let attempts = 0;
    while (isTooCloseToScroll(x) && attempts < 5) {
      // Try shifting left or right
      const shift = (rng() > 0.5 ? 1 : -1) * (MIN_SCROLL_DISTANCE + Math.floor(rng() * 40));
      x = Math.max(PLAYER_START_X + MIN_PLAYER_DISTANCE, Math.min(stageW - 50, baseX + shift));
      attempts++;
    }

    let type;
    if (i === enemyCount - 1 && stageNum >= 5) type = 4; // Boss from stage 5+
    else if (stageNum >= 2 && rng() < 0.12) type = 5;    // Swarm from stage 2+
    else {
      // Gradually introduce enemy types as stages progress
      let typePool;
      if (stageNum <= 1) typePool = [0, 0, 1];                          // Mostly soldiers, some spear
      else if (stageNum <= 3) typePool = [0, 1, 1, 6];                  // Add archers
      else if (stageNum <= 5) typePool = [0, 1, 2, 3, 6];              // Add brutes + ninjas
      else if (stageNum <= 8) typePool = [0, 1, 2, 3, 6, 6, 3];        // More archers & ninjas
      else if (stageNum <= 12) typePool = [0, 1, 2, 3, 6, 3, 2, 6];    // Balanced mix
      else typePool = [0, 1, 2, 3, 6, 3, 2, 6, 2];                     // Late game: heavy variety
      type = typePool[Math.floor(rng() * typePool.length)];
    }
    const et = ENEMY_TYPES[type];
    let onGround = true;
    let platIdx = -1;
    if (type !== 5) {
      const nearPlat = sortedPlats.findIndex(p => Math.abs(p.x + p.w / 2 - x) < 80);
      if (nearPlat >= 0 && rng() > 0.6) { onGround = false; platIdx = nearPlat; }
    }
    const platY = onGround ? getGroundY(x, heightmap) : sortedPlats[platIdx].y;
    const pL = Math.max(0, x - 80 - Math.floor(rng() * 60));
    const pR = Math.min(stageW - 40, x + 80 + Math.floor(rng() * 60));
    const dlg = ENEMY_DIALOGUES[Math.floor(rng() * ENEMY_DIALOGUES.length)];

    // Calculate platform-specific bounds for platform enemies
    let enemyPL = pL;
    let enemyPR = pR;
    if (!onGround && platIdx >= 0) {
      const plat = sortedPlats[platIdx];
      enemyPL = plat.x + 5;  // Keep enemy 5px from platform edge
      enemyPR = plat.x + plat.w - et.w - 5;
    }

    // Generate appearance seed for modular wokou look
    const appearSeed = Math.floor(rng() * 100000);

    enemies.push({
      id: i + 1, x: (!onGround && platIdx >= 0) ? Math.max(enemyPL, Math.min(enemyPR, x)) : x, y: platY - et.h, w: et.w, h: et.h,
      vy: 0,  // Vertical velocity for gravity
      dir: rng() > 0.5 ? 1 : -1,
      hp: et.baseHP + (type === 5 ? 0 : Math.min(15, Math.floor(Math.sqrt(stageNum) * 1.5))),
      maxHP: et.baseHP + (type === 5 ? 0 : Math.min(15, Math.floor(Math.sqrt(stageNum) * 1.5))),
      spd: type === 5 ? 0.5 : (et.name === 'ninja' ? 1.8 : et.name === 'archer' ? 0.6 : et.name === 'brute' ? 0.7 : et.name === 'boss' ? 0.6 : 1),
      dlg, showDlg: false, dTimer: 0, dlgDuration: 0,
      pL: enemyPL, pR: enemyPR, og: onGround, platIdx, type,
      appearSeed, // deterministic modular appearance
      state: 'idle', stateTimer: Math.floor(rng() * 120) + 60,
      alertRange: type === 5 ? 150 : (et.name === 'archer' ? 260 : et.name === 'ninja' ? 180 : et.name === 'boss' ? 250 : 200),
      chaseSpeed: type === 5 ? 0.8 : (et.name === 'archer' ? 0.8 : et.name === 'ninja' ? 2.5 : et.name === 'brute' ? 1.5 : et.name === 'boss' ? 1.2 : 1.8),
      // Death animation
      dying: false, deathTimer: 0, deathParticlesSpawned: false,
      // Attack system
      attackCooldown: 0, attackState: null, attackTimer: 0, attackHitDealt: false,
      shieldSkillIdx: -1, shieldVocab: null, shieldElement: null, shieldActive: false, shieldCooldown: 0,
      swarmOffsets: type === 5 ? Array.from({ length: 10 }, () => ({
        ox: (rng() - 0.5) * 30, oy: (rng() - 0.5) * 20,
        phase: rng() * Math.PI * 2, speed: 0.05 + rng() * 0.08,
      })) : null,
      swarmBuzzTimer: 0,
    });
  }

  // ── Elite Enemy (Mini-Boss) ── Stage 6+: one random enemy becomes Elite
  if (stageNum >= 6) {
    const ELITE_TITLES = [
      '铁壁将军', '赤焰魔', '暗影刺客', '雷霆武士', '石甲巨人',
      '风暴猎手', '冰霜剑豪', '烈火鬼王', '碎骨修罗', '噬魂夜叉',
    ];
    const eliteCandidates = enemies.filter(e => e.type !== 4 && e.type !== 5); // not boss or swarm
    if (eliteCandidates.length > 0) {
      const elite = eliteCandidates[Math.floor(rng() * eliteCandidates.length)];
      elite.isElite = true;
      elite.eliteTitle = ELITE_TITLES[Math.floor(rng() * ELITE_TITLES.length)];
      // 2× size
      elite.w = Math.round(elite.w * 2);
      elite.h = Math.round(elite.h * 2);
      elite.y = elite.y - (elite.h / 2); // adjust for increased height
      // 3× HP
      elite.hp *= 3;
      elite.maxHP *= 3;
      // Double shield (requires two breaks with different elements)
      elite.doubleShield = true;
      elite.shieldBreaks = 0; // tracks how many shields have been broken
      // Guaranteed battle cry on alert
      elite.showDlg = true;
      elite.dlgDuration = 480;
    }
  }

  // ── Environmental Hazards ──────────────────────────────────
  const hazards = [];

  // Vocab Barriers (stage 3+): vertical walls blocking path, must use matching skill
  if (stageNum >= 3) {
    const barrierCount = Math.min(4, 1 + Math.floor((stageNum - 3) / 3));
    const barrierSpacing = stageW / (barrierCount + 2);
    for (let i = 0; i < barrierCount; i++) {
      const bx = barrierSpacing * (i + 1.5) + Math.floor(rng() * 100 - 50);
      const clampedX = Math.max(600, Math.min(bx, stageW - 300));
      // Don't place too close to scrolls or other hazards
      const tooClose = scrollPositions.some(sc => Math.abs(sc.x - clampedX) < 120)
        || hazards.some(h => Math.abs(h.x - clampedX) < 200);
      if (tooClose) continue;
      const groundY = getGroundY(clampedX, heightmap);
      const barrierH = 60 + Math.floor(rng() * 20);
      hazards.push({
        type: 'barrier',
        x: clampedX, y: groundY - barrierH, w: 18, h: barrierH,
        hp: 1, maxHP: 1,
        skillIdx: -1, // assigned at stage init (needs skills)
        shatterTimer: -1,
        shatterParticles: false,
      });
    }
  }

  // Hanzi Boulders (stage 4+): roll from right, hanzi painted on, tap skill to shatter or jump
  if (stageNum >= 4) {
    const boulderCount = Math.min(5, 1 + Math.floor((stageNum - 4) / 2));
    for (let i = 0; i < boulderCount; i++) {
      const spawnX = 800 + Math.floor(rng() * (stageW - 1200));
      const tooClose = hazards.some(h => Math.abs(h.x - spawnX) < 250);
      if (tooClose) continue;
      const radius = 18 + Math.floor(rng() * 8);
      hazards.push({
        type: 'boulder',
        x: spawnX, y: -999, // off-screen until triggered
        radius,
        vx: 0, vy: 0,
        rollSpeed: -(1.8 + rng() * 1.2), // rolls leftward
        rotation: 0,
        skillIdx: -1, // assigned at stage init
        triggered: false,
        triggerX: spawnX, // player must pass this X to trigger
        shattered: false,
        shatterTimer: -1,
      });
    }
  }

  // Generate theme-specific decorations (less dense to avoid crowding)
  const decorations = [];
  if (theme.decorations) {
    const decorSpacing = 280 + Math.floor(rng() * 120);  // Wider spacing to avoid crowding
    for (let x = 100; x < stageW - 100; x += decorSpacing) {
      const decorType = theme.decorations[Math.floor(rng() * theme.decorations.length)];
      const decorX = x + Math.floor(rng() * 60 - 30);
      decorations.push({ x: decorX, type: decorType, scale: 0.8 + rng() * 0.4 });
    }
  }

  // Keep legacy trees/lanterns for backward compatibility, but reduce density
  const trees = [];
  for (let x = 60; x < stageW; x += 350 + Math.floor(rng() * 200)) trees.push(x);
  const lanterns = [];
  for (let x = 250; x < stageW; x += 400 + Math.floor(rng() * 200)) lanterns.push(x);

  return { stageW, isLongStage, scrollsPerStage, platforms, sortedPlats, scrollPositions, enemies, hazards, trees, lanterns, houses, decorations, themeIdx, heightmap, riverSections, puddles, clouds, weatherParticles };
};

// ============================================================
// DRAWING HELPERS
// ============================================================
// Scarf physics state (persists between frames)
let scarfSegments = null;
const initScarf = () => {
  scarfSegments = [];
  for (let i = 0; i < 6; i++) {
    scarfSegments.push({ x: 0, y: 0, vx: 0, vy: 0 });
  }
};

// Player animation pose system
const getPlayerPose = (animState, animFrame, facing) => {
  const pose = {
    torsoY: 0, torsoX: 0,
    leftLegX: 0, leftLegY: 0,
    rightLegX: 0, rightLegY: 0,
    leftArmY: 0, rightArmY: 0,
    leftArmAngle: 0, rightArmAngle: 0,
    headY: 0, eyesClosed: false, dustSpawn: false,
  };

  switch (animState) {
    case 'idle': {
      pose.torsoY = Math.sin(animFrame * 0.06) * 1.5;
      pose.headY = Math.sin(animFrame * 0.06) * 0.8;
      pose.leftArmAngle = Math.sin(animFrame * 0.04) * 0.05;
      pose.rightArmAngle = Math.sin(animFrame * 0.04 + 1) * 0.05;
      pose.eyesClosed = (animFrame % 180 > 174);
      break;
    }
    case 'run': {
      const phase = Math.floor((animFrame / 8) % 4);
      const stride = 4;
      if (phase === 0) { pose.leftLegX = stride; pose.rightLegX = -stride; }
      else if (phase === 1) { pose.leftLegX = 0; pose.rightLegX = 0; pose.leftLegY = -1; }
      else if (phase === 2) { pose.leftLegX = -stride; pose.rightLegX = stride; }
      else { pose.leftLegX = 0; pose.rightLegX = 0; pose.rightLegY = -1; }
      pose.torsoX = facing * 1;
      pose.torsoY = Math.abs(Math.sin(animFrame * 0.25)) * -1.5;
      pose.leftArmAngle = Math.sin(animFrame * 0.25) * 0.4;
      pose.rightArmAngle = -Math.sin(animFrame * 0.25) * 0.4;
      pose.dustSpawn = (animFrame % 16 === 0);
      break;
    }
    case 'jump': {
      // Matrix-style rising — tucked legs, arms swept back
      const jt = Math.min(animFrame / 20, 1); // normalize over 20 frames
      const tuck = Math.sin(jt * Math.PI); // peaks mid-jump
      pose.torsoY = -3 * tuck;
      pose.torsoRotation = -0.15 * tuck; // slight backward lean
      pose.leftLegY = 4 * tuck; pose.rightLegY = 4 * tuck; // tuck legs up
      pose.leftLegX = -2 * tuck; pose.rightLegX = 2 * tuck;
      pose.leftArmY = -6 * tuck; pose.rightArmY = -6 * tuck;
      pose.leftArmAngle = -0.8 * tuck; pose.rightArmAngle = 0.8 * tuck;
      pose.headY = -2 * tuck;
      break;
    }
    case 'jump_forward': {
      // Matrix bullet-time forward leap — body horizontal, legs kicked back
      const ft = Math.min(animFrame / 18, 1);
      const arc = Math.sin(ft * Math.PI);
      pose.torsoRotation = -0.4 - 0.3 * arc; // lean forward dramatically
      pose.torsoY = -2;
      pose.torsoX = facing * 3 * arc;
      pose.leftLegY = 6 * arc; pose.rightLegY = 3 * arc; // legs trailing
      pose.leftLegX = -4 * arc; pose.rightLegX = -2 * arc;
      pose.leftArmY = -5; pose.rightArmY = -3;
      pose.leftArmAngle = -1.2 * arc; // arm thrust forward
      pose.rightArmAngle = 0.6 * arc; // arm swept back
      pose.headY = -1;
      break;
    }
    case 'jump_backward': {
      // Matrix backflip — full rotation
      const bt = Math.min(animFrame / 22, 1);
      const flipAngle = bt * Math.PI * 2; // full 360
      const arc = Math.sin(bt * Math.PI);
      pose.torsoRotation = 0.5 + flipAngle * 0.15; // body rotating back
      pose.torsoY = -4 * arc;
      pose.torsoX = -facing * 2 * arc;
      pose.leftLegY = 5 * Math.sin(flipAngle * 0.5); pose.rightLegY = 3 * Math.sin(flipAngle * 0.5 + 0.5);
      pose.leftLegX = 2 * arc; pose.rightLegX = -2 * arc;
      pose.leftArmY = -4 * arc; pose.rightArmY = -4 * arc;
      pose.leftArmAngle = -0.6 - 0.4 * Math.sin(flipAngle); pose.rightArmAngle = 0.6 + 0.4 * Math.sin(flipAngle);
      pose.headY = -2 * arc;
      break;
    }
    case 'double_jump': {
      // Matrix aerial spin — corkscrew with spread limbs
      const dt = Math.min(animFrame / 16, 1);
      const spin = Math.sin(dt * Math.PI * 3); // rapid spin oscillation
      const arc = Math.sin(dt * Math.PI);
      pose.torsoRotation = spin * 0.3;
      pose.torsoY = -3 * arc;
      pose.leftLegY = 5 * arc; pose.rightLegY = 5 * arc;
      pose.leftLegX = -4 * spin; pose.rightLegX = 4 * spin; // legs spread in spin
      pose.leftArmY = -6 * arc; pose.rightArmY = -6 * arc;
      pose.leftArmAngle = -1.0 + spin * 0.5; pose.rightArmAngle = 1.0 - spin * 0.5;
      pose.headY = -1;
      break;
    }
    case 'fall': {
      // Matrix slow-descent — arms spread wide, body slightly arched
      const flt = Math.min(animFrame / 15, 1);
      const spread = Math.min(1, flt * 2); // arms spread over first 7 frames
      pose.torsoRotation = 0.08; // slight backward arch
      pose.leftArmAngle = -0.9 * spread; pose.rightArmAngle = 0.9 * spread; // wide spread
      pose.leftArmY = -3 * spread; pose.rightArmY = -3 * spread;
      pose.leftLegY = -3 * spread; pose.rightLegY = -3 * spread; // legs tucked slightly forward
      pose.leftLegX = -1; pose.rightLegX = 1;
      pose.headY = -1;
      break;
    }
    case 'drinking': {
      // Tilt head back, both arms raised holding potion
      const dt = Math.min(animFrame / 20, 1);
      const lift = Math.sin(dt * Math.PI * 0.5); // smooth lift
      const gulp = animFrame > 20 ? Math.sin((animFrame - 20) * 0.25) * 1.5 : 0;
      pose.headY = -3 * lift + gulp; // head tilts back
      pose.leftArmAngle = -1.2 * lift; pose.rightArmAngle = -1.0 * lift; // arms raise to mouth
      pose.leftArmY = -8 * lift; pose.rightArmY = -8 * lift;
      pose.torsoX = 0;
      pose.torsoY = 1 * lift; // slight lean back
      break;
    }
    case 'attack': {
      const t = Math.min(animFrame / 15, 1);
      const swing = t < 0.4 ? t / 0.4 : 1 - (t - 0.4) / 0.6;
      pose.rightArmAngle = -1.3 * swing;
      pose.rightArmY = -3 * swing;
      pose.torsoX = facing * 2 * swing;
      pose.leftArmAngle = 0.3 * swing;
      break;
    }
    case 'hurt': {
      const t = Math.min(animFrame / 15, 1);
      const intensity = 1 - t;
      pose.torsoX = -facing * 3 * intensity;
      pose.leftArmAngle = -0.5 * intensity;
      pose.rightArmAngle = 0.5 * intensity;
      pose.leftArmY = -2 * intensity;
      pose.rightArmY = -2 * intensity;
      pose.headY = 1 * intensity;
      break;
    }
  }
  return pose;
};

const drawPlayer = (ctx, x, y, f, gnd, frame, pvx = 0, pvy = 0, pose = null) => {
  if (!scarfSegments) initScarf();

  ctx.save();
  ctx.translate(x + 14, y);
  ctx.scale(f > 0 ? 1 : -1, 1);

  // Pose-driven offsets (fallback to classic sine wave when no pose)
  const pTX = pose ? pose.torsoX : 0;
  const pTY = pose ? pose.torsoY : 0;
  const pHY = pose ? pose.headY : 0;
  const pLLX = pose ? pose.leftLegX : 0;
  const pLLY = pose ? pose.leftLegY : 0;
  const pRLX = pose ? pose.rightLegX : 0;
  const pRLY = pose ? pose.rightLegY : 0;
  const lo = pose ? 0 : (gnd ? Math.sin(frame * 0.12) * 3 : 2); // legacy fallback

  // === FLOWING SCARF (simplified physics) ===
  const scarfAnchorX = -6;
  const scarfAnchorY = 6;

  scarfSegments[0].x = scarfAnchorX;
  scarfSegments[0].y = scarfAnchorY;

  for (let i = 1; i < scarfSegments.length; i++) {
    const seg = scarfSegments[i];
    const prev = scarfSegments[i - 1];
    seg.vx += Math.sin(frame * 0.05) * 0.2 - (pvx * f * 0.12);
    seg.vy += 0.12;
    seg.vx *= 0.9;
    seg.vy *= 0.9;
    seg.x += seg.vx;
    seg.y += seg.vy;
    const dx = seg.x - prev.x, dy = seg.y - prev.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > 4) {
      seg.x = prev.x + dx * 4 / dist;
      seg.y = prev.y + dy * 4 / dist;
    }
  }

  // Draw scarf
  ctx.strokeStyle = '#c0392b';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(scarfSegments[0].x, scarfSegments[0].y);
  for (let i = 1; i < scarfSegments.length; i++) {
    ctx.lineTo(scarfSegments[i].x, scarfSegments[i].y);
  }
  ctx.stroke();
  ctx.strokeStyle = '#e74c3c';
  ctx.lineWidth = 3;
  ctx.stroke();

  // === CLASSIC PIXEL SAMURAI (with animation poses) ===

  // Apply torso rotation for acrobatic moves (Matrix jumps)
  const pTR = pose ? (pose.torsoRotation || 0) : 0;
  if (pTR) {
    ctx.save();
    ctx.translate(pTX, 17 + pTY); // rotate around torso center
    ctx.rotate(pTR);
    ctx.translate(-pTX, -(17 + pTY));
  }

  // Boots
  ctx.fillStyle = '#3a2518';
  ctx.fillRect(-8 + pLLX, 32 + pLLY, 7, 8);
  ctx.fillRect(1 + lo + pRLX, 32 + pRLY, 7, 8);

  // Legs (hakama pants)
  ctx.fillStyle = '#1a3a6a';
  ctx.fillRect(-9 + pLLX, 22 + pLLY, 8, 12);
  ctx.fillRect(1 + lo * 0.5 + pRLX, 22 + pRLY, 8, 12);

  // Torso (gi/kimono)
  ctx.fillStyle = '#2851a3';
  ctx.fillRect(-10 + pTX, 10 + pTY, 20, 14);

  // Kimono collar/trim
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(-10 + pTX, 10 + pTY, 20, 3);
  ctx.fillRect(-8 + pTX, 16 + pTY, 3, 6);
  ctx.fillRect(5 + pTX, 16 + pTY, 3, 6);

  // Shoulder armor
  ctx.fillStyle = '#7f1d1d';
  ctx.fillRect(-13 + pTX, 9 + pTY, 5, 6);
  ctx.fillRect(8 + pTX, 9 + pTY, 5, 6);

  // Left arm (with rotation)
  ctx.save();
  ctx.translate(-10 + pTX, 13 + pTY);
  ctx.rotate(pose ? pose.leftArmAngle : 0);
  ctx.fillStyle = '#deb887';
  ctx.fillRect(-2, 2 + (pose ? pose.leftArmY : 0), 4, 8);
  ctx.restore();

  // Right arm (with rotation)
  ctx.save();
  ctx.translate(10 + pTX, 13 + pTY);
  ctx.rotate(pose ? pose.rightArmAngle : 0);
  ctx.fillStyle = '#deb887';
  ctx.fillRect(-2, 2 + (pose ? pose.rightArmY : 0), 4, 8);
  ctx.restore();

  // Head/face
  ctx.fillStyle = '#deb887';
  ctx.fillRect(-7 + pTX, -4 + pHY + pTY, 14, 14);

  // Headband
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(-8 + pTX, -1 + pHY + pTY, 16, 3);

  // Headband tail
  ctx.fillStyle = '#e74c3c';
  ctx.fillRect(8 + pTX, -1 + pHY + pTY, 6, 2);
  ctx.fillRect(8 + pTX, 1 + pHY + pTY, 4, 2);

  // Hair
  ctx.fillStyle = '#1a1a2e';
  ctx.fillRect(-7 + pTX, -6 + pHY + pTY, 14, 4);
  ctx.fillRect(-7 + pTX, -4 + pHY + pTY, 3, 4);
  ctx.fillRect(8 + pTX, -4 + pHY + pTY, 3, 4);

  // Eyes (skip when blinking)
  if (!(pose && pose.eyesClosed)) {
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(-3 + pTX, 2 + pHY + pTY, 3, 3);
    ctx.fillRect(3 + pTX, 2 + pHY + pTY, 3, 3);
    ctx.fillStyle = '#fff';
    ctx.fillRect(-2 + pTX, 3 + pHY + pTY, 1, 1);
    ctx.fillRect(4 + pTX, 3 + pHY + pTY, 1, 1);
  } else {
    // Closed eyes (horizontal lines)
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(-3 + pTX, 3 + pHY + pTY, 3, 1);
    ctx.fillRect(3 + pTX, 3 + pHY + pTY, 3, 1);
  }

  // Mouth
  ctx.fillStyle = '#a0522d';
  ctx.fillRect(-1 + pTX, 7 + pHY + pTY, 4, 1);

  // === KATANA (sheathed on back) ===
  ctx.fillStyle = '#8B7355';
  ctx.fillRect(-14 + pTX, 18 + pTY, 3, 6);
  ctx.fillStyle = '#d4d4d8';
  ctx.fillRect(-15 + pTX, 6 + pTY, 2, 14);

  // Close torso rotation context
  if (pTR) ctx.restore();

  ctx.restore();
};

// Deterministic hash from seed for modular part selection
const seedPart = (seed, mod) => ((seed * 2654435761) >>> 0) % mod;
const seedPart2 = (seed, mod) => ((seed * 340573321 + 7919) >>> 0) % mod;
const seedPart3 = (seed, mod) => ((seed * 1103515245 + 12345) >>> 0) % mod;
const seedPart4 = (seed, mod) => ((seed * 6364136223 + 1442695) >>> 0) % mod;

const drawEnemy = (ctx, e, frame, skills) => {
  if (e.type === 5) { drawSwarm(ctx, e, frame, skills); return; }

  const et = ENEMY_TYPES[e.type], c = et.colors;
  const seed = e.appearSeed || 0;
  // Derive modular parts from seed
  const hatStyle = e.type === 4 ? 3 : seedPart(seed, WOKOU_PARTS.hats);       // boss always wide-brim
  const beardStyle = e.type === 3 ? 0 : seedPart2(seed, WOKOU_PARTS.beards);  // ninja no beard
  const robeStyle = seedPart3(seed, WOKOU_PARTS.robeStyles);
  const accessory = seedPart4(seed, WOKOU_PARTS.accessories);
  const robeVariant = WOKOU_PARTS.robeVariants[seedPart(seed + 7, WOKOU_PARTS.robeVariants.length)];
  const robeColor = robeVariant[seedPart2(seed + 3, robeVariant.length)];

  ctx.save();

  ctx.translate(e.x + e.w / 2, e.y);
  ctx.scale(e.dir, 1);

  const sc = e.type === 4 ? 1.2 : e.type === 2 ? 1.1 : e.type === 3 ? 0.9 : 1;
  const eliteSc = e.isElite ? 2 : 1;
  ctx.scale(sc * eliteSc, sc * eliteSc);

  const idle = e.state === 'idle';
  const lo = idle ? 0 : Math.sin(frame * 0.15) * 2;
  const attacking = e.attackState === 'telegraph' || e.attackState === 'attack';
  const armSwing = attacking ? Math.sin(frame * 0.4) * 8 : 0;

  // ============ LEGS (loose pants / leg wrappings) ============
  ctx.fillStyle = c.pants;
  // Left leg
  ctx.fillRect(-6, 30 + lo, 5, 10);
  // Right leg
  ctx.fillRect(1, 30 - lo, 5, 10);
  // Feet (straw sandals)
  ctx.fillStyle = '#8a7a5a';
  ctx.fillRect(-7, 39 + lo, 7, 2);
  ctx.fillRect(0, 39 - lo, 7, 2);
  // Leg wrapping detail
  ctx.strokeStyle = 'rgba(90,80,60,0.5)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(-5, 32 + lo); ctx.lineTo(-2, 34 + lo);
  ctx.moveTo(2, 32 - lo); ctx.lineTo(5, 34 - lo);
  ctx.stroke();

  // ============ ROBE / TORSO ============
  // Main robe body — varies by robeStyle
  ctx.fillStyle = robeColor;
  if (robeStyle === 1) {
    // Cross-collar wrap — slightly wider with V-neck
    ctx.beginPath();
    ctx.moveTo(-10, 8); ctx.lineTo(10, 8); ctx.lineTo(9, 32);
    ctx.lineTo(-9, 32); ctx.closePath(); ctx.fill();
    // Cross-collar V
    ctx.strokeStyle = c.sash;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-4, 8); ctx.lineTo(0, 16); ctx.lineTo(4, 8);
    ctx.stroke();
  } else if (robeStyle === 2) {
    // Patched robe — patches of different shade
    ctx.fillRect(-9, 8, 18, 24);
    const patchColor = robeVariant[(seedPart(seed + 11, robeVariant.length))];
    ctx.fillStyle = patchColor;
    ctx.fillRect(-8, 14, 6, 5);
    ctx.fillRect(3, 20, 5, 6);
  } else if (robeStyle === 3) {
    // Open chest — robe open revealing skin
    ctx.fillRect(-9, 8, 18, 24);
    ctx.fillStyle = c.skin;
    ctx.fillRect(-3, 8, 6, 8);
  } else if (robeStyle === 4) {
    // Layered robe — inner and outer layer visible
    ctx.fillRect(-10, 8, 20, 24);
    ctx.fillStyle = c.sash;
    ctx.fillRect(-9, 8, 4, 22);
    ctx.fillRect(5, 8, 4, 22);
  } else {
    // Plain robe
    ctx.fillRect(-9, 8, 18, 24);
  }

  // Sash / belt
  ctx.fillStyle = c.sash;
  ctx.fillRect(-10, 20, 20, 3);
  // Sash knot
  ctx.fillRect(7, 19, 4, 5);

  // ============ ARMS (skin + sleeve) ============
  ctx.fillStyle = robeColor;
  // Sleeves (wide, traditional)
  ctx.fillRect(-13, 10, 5, 10);
  ctx.fillRect(8, 10, 5, 10);
  // Forearms (skin)
  ctx.fillStyle = c.skin;
  ctx.fillRect(-12, 18 + armSwing * 0.3, 3, 6);
  ctx.fillRect(9, 18 - armSwing * 0.3, 3, 6);
  // Hands
  ctx.fillRect(-12, 23 + armSwing * 0.3, 3, 3);
  ctx.fillRect(9, 23 - armSwing * 0.3, 3, 3);

  // ============ HEAD ============
  // Neck
  ctx.fillStyle = c.skin;
  ctx.fillRect(-2, 4, 4, 5);
  // Head shape (oval)
  ctx.fillStyle = c.skin;
  ctx.beginPath();
  ctx.ellipse(0, -2, 7, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyes — small dark dots, menacing
  ctx.fillStyle = '#1a0a0a';
  if (idle) {
    // Narrowed / sleepy
    ctx.fillRect(-4, -2, 2.5, 1.5);
    ctx.fillRect(1.5, -2, 2.5, 1.5);
  } else {
    // Alert / wide
    ctx.fillRect(-4, -3, 3, 2.5);
    ctx.fillRect(1.5, -3, 3, 2.5);
    // Eye glint
    ctx.fillStyle = '#fff';
    ctx.fillRect(-3.5, -2.5, 1, 1);
    ctx.fillRect(2, -2.5, 1, 1);
  }

  // Eyebrows (angry)
  ctx.strokeStyle = c.hair;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-5, -5); ctx.lineTo(-1.5, -4);
  ctx.moveTo(5, -5); ctx.lineTo(1.5, -4);
  ctx.stroke();

  // Nose (small line)
  ctx.strokeStyle = 'rgba(80,50,30,0.4)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(0, -1); ctx.lineTo(0.5, 1);
  ctx.stroke();

  // Mouth (thin line or smirk)
  ctx.strokeStyle = 'rgba(100,40,30,0.5)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  if (attacking) {
    // Open mouth — battle cry
    ctx.moveTo(-2, 3); ctx.quadraticCurveTo(0, 5, 2, 3);
  } else {
    ctx.moveTo(-2, 2.5); ctx.lineTo(2, 2.5);
  }
  ctx.stroke();

  // ============ FACIAL HAIR (modular) ============
  ctx.fillStyle = c.hair;
  if (beardStyle === 1) {
    // Thin mustache
    ctx.fillRect(-3, 1.5, 2.5, 1);
    ctx.fillRect(0.5, 1.5, 2.5, 1);
  } else if (beardStyle === 2) {
    // Goatee
    ctx.fillRect(-1.5, 3, 3, 3);
    ctx.fillRect(-1, 5.5, 2, 2);
  } else if (beardStyle === 3) {
    // Full beard (wispy)
    ctx.beginPath();
    ctx.moveTo(-4, 2); ctx.quadraticCurveTo(-3, 8, 0, 9);
    ctx.quadraticCurveTo(3, 8, 4, 2);
    ctx.fill();
  } else if (beardStyle === 4) {
    // Stubble (dots)
    ctx.globalAlpha = 0.3;
    for (let bx = -3; bx <= 3; bx += 1.5) {
      for (let by = 2; by <= 5; by += 1.5) {
        ctx.fillRect(bx, by, 0.8, 0.8);
      }
    }
    ctx.globalAlpha = e.shieldActive ? 0.5 : 1;
  }

  // ============ HAT / HEADWEAR (modular) ============
  if (hatStyle === 0) {
    // Conical straw hat (斗笠 dǒulì)
    ctx.fillStyle = '#c8b888';
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(-14, -5);
    ctx.lineTo(14, -5);
    ctx.closePath();
    ctx.fill();
    // Hat brim detail
    ctx.strokeStyle = '#a09060';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-12, -6); ctx.lineTo(12, -6);
    ctx.moveTo(-10, -8); ctx.lineTo(10, -8);
    ctx.stroke();
    // Hat tip
    ctx.fillStyle = '#a09060';
    ctx.beginPath();
    ctx.arc(0, -13, 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (hatStyle === 1) {
    // Bandana (头巾)
    ctx.fillStyle = c.sash;
    ctx.beginPath();
    ctx.moveTo(-7, -6); ctx.quadraticCurveTo(0, -12, 7, -6);
    ctx.lineTo(7, -3); ctx.lineTo(-7, -3); ctx.closePath();
    ctx.fill();
    // Bandana tail
    ctx.fillRect(5, -5, 3, 6);
    ctx.fillRect(6, -1, 2, 4);
    // Knot
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.fillRect(5, -3, 2, 2);
  } else if (hatStyle === 2) {
    // Topknot (髻)
    ctx.fillStyle = c.hair;
    // Hair pulled back
    ctx.beginPath();
    ctx.ellipse(0, -6, 6, 4, 0, Math.PI, 0);
    ctx.fill();
    // Topknot bun
    ctx.beginPath();
    ctx.ellipse(0, -11, 3, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Hair pin
    ctx.strokeStyle = '#b0a080';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-4, -12); ctx.lineTo(4, -10);
    ctx.stroke();
  } else if (hatStyle === 3) {
    // Wide-brim hat (boss style / pirate captain hat)
    ctx.fillStyle = '#3a2a1a';
    // Brim
    ctx.fillRect(-16, -6, 32, 3);
    // Crown
    ctx.fillRect(-8, -13, 16, 8);
    // Hat band
    ctx.fillStyle = c.sash;
    ctx.fillRect(-8, -7, 16, 2);
    // Brim edge highlight
    ctx.strokeStyle = '#5a4a3a';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-15, -4); ctx.lineTo(15, -4);
    ctx.stroke();
  } else if (hatStyle === 4) {
    // Bare head — just hair
    ctx.fillStyle = c.hair;
    ctx.beginPath();
    ctx.ellipse(0, -6, 7, 5, 0, Math.PI + 0.3, -0.3);
    ctx.fill();
  } else if (hatStyle === 5) {
    // Hood / cowl
    ctx.fillStyle = robeColor;
    ctx.beginPath();
    ctx.moveTo(-8, 0); ctx.quadraticCurveTo(-9, -10, 0, -13);
    ctx.quadraticCurveTo(9, -10, 8, 0);
    ctx.fill();
    // Hood shadow
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.beginPath();
    ctx.moveTo(-6, -2); ctx.quadraticCurveTo(0, -4, 6, -2);
    ctx.lineTo(5, -1); ctx.lineTo(-5, -1); ctx.closePath();
    ctx.fill();
  }

  // ============ ACCESSORY (modular) ============
  if (accessory === 1) {
    // Earring
    ctx.fillStyle = '#c8a840';
    ctx.beginPath();
    ctx.arc(-7, 1, 1.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (accessory === 2) {
    // Scar across face
    ctx.strokeStyle = 'rgba(160,60,60,0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-5, -4); ctx.lineTo(3, 3);
    ctx.stroke();
  } else if (accessory === 3) {
    // Eyepatch
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(1, -4, 4, 3.5);
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(3, -4); ctx.lineTo(5, -8);
    ctx.moveTo(3, -4); ctx.lineTo(-5, -6);
    ctx.stroke();
  }

  // ============ WEAPON (by enemy type) ============
  const handY = 22 + armSwing * 0.3; // Weapon anchor at hand level
  if (e.type === 1) {
    // Spear (长枪) — bamboo shaft + metal tip, held from hand
    ctx.fillStyle = '#8a7a50';
    ctx.fillRect(10, handY - 20, 2, 28);
    // Spearhead
    ctx.fillStyle = '#a0a0a0';
    ctx.beginPath();
    ctx.moveTo(11, handY - 26);
    ctx.lineTo(8, handY - 20);
    ctx.lineTo(14, handY - 20);
    ctx.closePath();
    ctx.fill();
    // Red tassel
    ctx.fillStyle = '#c03020';
    ctx.fillRect(9, handY - 20, 4, 3);
  } else if (e.type === 3) {
    // Ninja — short dao (刀) or kunai, held at hand
    ctx.fillStyle = '#888';
    ctx.save();
    ctx.translate(11, handY);
    ctx.rotate(attacking ? -0.5 + armSwing * 0.04 : 0.1);
    // Blade
    ctx.fillRect(0, -10, 2, 12);
    // Curved tip
    ctx.beginPath();
    ctx.moveTo(0, -10); ctx.quadraticCurveTo(3, -12, 2, -10);
    ctx.fill();
    // Handle wrap
    ctx.fillStyle = '#3a2a1a';
    ctx.fillRect(-1, 1, 4, 5);
    ctx.restore();
  } else if (e.type === 4) {
    // Boss — large curved dao (大刀), held at hand
    ctx.fillStyle = '#999';
    ctx.save();
    ctx.translate(11, handY - 2);
    ctx.rotate(attacking ? -0.3 + armSwing * 0.03 : 0.15);
    // Wide blade
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(20, -3);
    ctx.quadraticCurveTo(24, -5, 22, 0);
    ctx.lineTo(20, 2); ctx.lineTo(0, 3);
    ctx.closePath();
    ctx.fill();
    // Blade edge highlight
    ctx.strokeStyle = '#bbb';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(2, 0); ctx.lineTo(20, -2);
    ctx.stroke();
    // Handle
    ctx.fillStyle = '#5a3a1a';
    ctx.fillRect(-7, -1, 8, 5);
    // Guard
    ctx.fillStyle = '#c8a840';
    ctx.fillRect(-1, -2, 2, 7);
    ctx.restore();
  } else if (e.type === 6) {
    // Archer — bow + arrow, held at hand
    ctx.save();
    ctx.translate(11, handY - 4);
    ctx.rotate(attacking ? -0.2 + armSwing * 0.02 : 0.05);
    // Bow (curved wooden arc)
    ctx.strokeStyle = '#7a5a30';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.quadraticCurveTo(10, 0, 0, 12);
    ctx.stroke();
    // Bowstring
    ctx.strokeStyle = '#c8c0a0';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    if (attacking) {
      // String pulled back
      ctx.quadraticCurveTo(-6, 0, 0, 12);
    } else {
      ctx.lineTo(0, 12);
    }
    ctx.stroke();
    // Arrow (when not just fired)
    if (e.attackState !== 'recovery') {
      ctx.fillStyle = '#8a7a50';
      ctx.fillRect(-2, -1, 14, 1.2);
      // Arrowhead
      ctx.fillStyle = '#a0a0a0';
      ctx.beginPath();
      ctx.moveTo(12, -2.5); ctx.lineTo(16, -0.3); ctx.lineTo(12, 1.5);
      ctx.closePath();
      ctx.fill();
      // Fletching
      ctx.fillStyle = '#c03020';
      ctx.fillRect(-2, -2.5, 3, 1);
      ctx.fillRect(-2, 0.8, 3, 1);
    }
    ctx.restore();
  } else {
    // Soldier / default — straight sword (剑) or sabre, held at hand
    ctx.fillStyle = '#999';
    ctx.save();
    ctx.translate(10, handY - 2);
    ctx.rotate(attacking ? -0.4 + armSwing * 0.03 : 0.1);
    ctx.fillRect(0, -2, 14, 2);
    // Guard
    ctx.fillStyle = '#6a5a3a';
    ctx.fillRect(-2, -3, 3, 5);
    // Handle
    ctx.fillStyle = '#4a3020';
    ctx.fillRect(-5, -2, 4, 3);
    ctx.restore();
  }

  // ============ INK OUTLINE (brush-stroke contour) ============
  ctx.strokeStyle = INK.inkSolid;
  ctx.lineWidth = 1.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Body silhouette outline
  ctx.beginPath();
  ctx.moveTo(-10, 8);
  ctx.lineTo(-10, 31); ctx.lineTo(-6, 31);
  ctx.lineTo(-6, 20); ctx.lineTo(6, 20);
  ctx.lineTo(6, 31); ctx.lineTo(10, 31);
  ctx.lineTo(10, 8);
  ctx.closePath();
  ctx.stroke();

  // Head outline
  ctx.beginPath();
  ctx.ellipse(0, -2, 7.5, 8.5, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Sleep Zs for idle
  if (idle) {
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.font = '8px serif';
    ctx.textAlign = 'center';
    const zOffset = Math.sin(frame * 0.05) * 2;
    ctx.fillText('z', -2, -16 + zOffset);
    ctx.fillText('z', 4, -20 + zOffset * 1.2);
    ctx.textAlign = 'left';
  }

  ctx.restore();

  // === HELD SHIELD (faces player) ===
  // Draw shield on the side facing the player, overlapping the enemy body
  if (e.shieldActive && e.shieldVocab && skills) {
    const centerX = e.x + e.w / 2;
    const centerY = e.y + e.h / 2;

    // Subtle ground aura (mystical glow)
    const auraRadius = e.w * 0.7;
    const auraPulse = 1 + Math.sin(frame * 0.03) * 0.1;
    ctx.fillStyle = 'rgba(120,80,60,0.15)';
    ctx.beginPath();
    ctx.ellipse(centerX, e.y + e.h + 2, auraRadius * auraPulse, auraRadius * 0.25, 0, 0, Math.PI * 2);
    ctx.fill();

    // Shield faces the player — positioned on the side toward the player, overlapping the enemy
    const playerX = _playerPosRef?.x ?? centerX;
    const facingDir = playerX < centerX ? -1 : 1; // -1 = player is left, shield goes left
    const shieldOffsetX = facingDir * (e.w * 0.2); // Overlap into enemy body
    const shieldX = centerX + shieldOffsetX;
    const shieldY = centerY - 4 + Math.sin(frame * 0.06) * 1.5; // Subtle hover
    const shieldTilt = facingDir * 0.08; // Slight tilt toward player

    ctx.save();
    ctx.translate(shieldX, shieldY);
    ctx.rotate(shieldTilt);

    // Shield dimensions (scale with hanzi length)
    const hanziLen = e.shieldVocab.hanzi.length;
    const shieldW = Math.max(36, 24 + hanziLen * 10);
    const shieldH = 44;

    // Shield shadow
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.moveTo(2, -shieldH * 0.42);
    ctx.bezierCurveTo(shieldW * 0.52, -shieldH * 0.42, shieldW * 0.52, shieldH * 0.12, shieldW * 0.52, shieldH * 0.12);
    ctx.bezierCurveTo(shieldW * 0.52, shieldH * 0.38, shieldW * 0.17, shieldH * 0.52, 2, shieldH * 0.58);
    ctx.bezierCurveTo(-shieldW * 0.13, shieldH * 0.52, -shieldW * 0.48, shieldH * 0.38, -shieldW * 0.48, shieldH * 0.12);
    ctx.bezierCurveTo(-shieldW * 0.48, -shieldH * 0.08, -shieldW * 0.48, -shieldH * 0.42, 2, -shieldH * 0.42);
    ctx.closePath();
    ctx.fill();

    // Shield shape (heater/kite shield - rounded top, pointed bottom)
    ctx.beginPath();
    ctx.moveTo(0, -shieldH * 0.42);  // Top center
    ctx.bezierCurveTo(
      shieldW * 0.5, -shieldH * 0.42,
      shieldW * 0.5, -shieldH * 0.08,
      shieldW * 0.5, shieldH * 0.12
    );
    ctx.bezierCurveTo(
      shieldW * 0.5, shieldH * 0.36,
      shieldW * 0.15, shieldH * 0.5,
      0, shieldH * 0.56
    );
    ctx.bezierCurveTo(
      -shieldW * 0.15, shieldH * 0.5,
      -shieldW * 0.5, shieldH * 0.36,
      -shieldW * 0.5, shieldH * 0.12
    );
    ctx.bezierCurveTo(
      -shieldW * 0.5, -shieldH * 0.08,
      -shieldW * 0.5, -shieldH * 0.42,
      0, -shieldH * 0.42
    );
    ctx.closePath();

    // Shield base color (dark bronze/iron)
    ctx.fillStyle = '#4a3c2e';
    ctx.fill();

    // Inner gradient for metallic look
    const shieldGrad = ctx.createRadialGradient(
      -shieldW * 0.15, -shieldH * 0.12, 0,
      0, 0, shieldW * 0.55
    );
    shieldGrad.addColorStop(0, 'rgba(140,120,90,0.6)');
    shieldGrad.addColorStop(0.4, 'rgba(90,75,55,0.4)');
    shieldGrad.addColorStop(1, 'rgba(30,25,20,0.5)');
    ctx.fillStyle = shieldGrad;
    ctx.fill();

    // Shield border (dark edge)
    ctx.strokeStyle = '#2a2420';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Inner rim highlight
    ctx.save();
    ctx.scale(0.88, 0.88);
    ctx.beginPath();
    ctx.moveTo(0, -shieldH * 0.42);
    ctx.bezierCurveTo(shieldW * 0.5, -shieldH * 0.42, shieldW * 0.5, -shieldH * 0.08, shieldW * 0.5, shieldH * 0.12);
    ctx.bezierCurveTo(shieldW * 0.5, shieldH * 0.36, shieldW * 0.15, shieldH * 0.5, 0, shieldH * 0.56);
    ctx.bezierCurveTo(-shieldW * 0.15, shieldH * 0.5, -shieldW * 0.5, shieldH * 0.36, -shieldW * 0.5, shieldH * 0.12);
    ctx.bezierCurveTo(-shieldW * 0.5, -shieldH * 0.08, -shieldW * 0.5, -shieldH * 0.42, 0, -shieldH * 0.42);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(180,160,120,0.4)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // Metal studs/rivets on corners
    const studPositions = [
      { x: 0, y: -shieldH * 0.32 },
      { x: -shieldW * 0.32, y: 0 },
      { x: shieldW * 0.32, y: 0 },
      { x: 0, y: shieldH * 0.38 }
    ];
    studPositions.forEach(pos => {
      ctx.fillStyle = '#6a5a4a';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.beginPath();
      ctx.arc(pos.x - 0.5, pos.y - 0.5, 1.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Hanzi text (WHITE for contrast against dark shield) — scale down for longer terms
    const fontSize = hanziLen <= 2 ? Math.max(18, Math.min(24, shieldW * 0.5)) : hanziLen === 3 ? 14 : 11;
    ctx.font = `bold ${fontSize}px "Noto Serif SC", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Text shadow for depth
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillText(e.shieldVocab.hanzi, 1, 2);

    // Main white hanzi
    ctx.fillStyle = '#ffffff';
    ctx.fillText(e.shieldVocab.hanzi, 0, 0);

    // Subtle glow effect
    ctx.save();
    ctx.globalAlpha = 0.25;
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 6;
    ctx.fillText(e.shieldVocab.hanzi, 0, 0);
    ctx.restore();

    ctx.restore();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }
};

const drawSwarm = (ctx, e, frame, skills) => {
  if (!e.swarmOffsets) return;

  const cx = e.x + e.w / 2;
  const cy = e.y + e.h / 2;

  // When shielded, draw swarm as ghostly (50% opacity)
  ctx.save();
  if (e.shieldActive) {
    ctx.globalAlpha = 0.5;
  }

  // Organic ink cloud base
  drawInkWash(ctx, cx, cy, 35, 'rgba(80,120,60,0.25)', 0.4);

  // Swirling ink effect
  ctx.strokeStyle = INK.inkLight;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const angle = frame * 0.02 + i * 2;
    const r = 20 + i * 5;
    ctx.moveTo(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r);
    ctx.arc(cx, cy, r, angle, angle + Math.PI * 0.5);
  }
  ctx.stroke();

  // Individual bugs as ink dots
  e.swarmOffsets.forEach((bug, i) => {
    const jx = cx + bug.ox + Math.sin(frame * bug.speed + bug.phase) * 8;
    const jy = cy + bug.oy + Math.cos(frame * bug.speed * 1.3 + bug.phase) * 5;

    // Bug body
    ctx.fillStyle = INK.inkDark;
    ctx.beginPath();
    ctx.ellipse(jx, jy, 2.5, 1.5, bug.phase, 0, Math.PI * 2);
    ctx.fill();

    // Wings (flickering)
    if ((frame + i * 3) % 4 < 2) {
      ctx.fillStyle = 'rgba(180, 220, 100, 0.4)';
      ctx.beginPath();
      ctx.ellipse(jx - 2, jy - 1, 2, 1, -0.3, 0, Math.PI * 2);
      ctx.ellipse(jx + 2, jy - 1, 2, 1, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Restore full opacity before drawing talisman
  ctx.restore();

  // Held shield for swarm (faces player)
  if (e.shieldActive && e.shieldVocab && skills) {
    const playerX = _playerPosRef?.x ?? cx;
    const facingDir = playerX < cx ? -1 : 1;
    const shieldOffsetX = facingDir * (e.w * 0.15);
    const shieldX = cx + shieldOffsetX;
    const shieldY = cy - 6 + Math.sin(frame * 0.06) * 1.5;
    const shieldTilt = facingDir * 0.06;

    ctx.save();
    ctx.translate(shieldX, shieldY);
    ctx.rotate(shieldTilt);

    const hanziLen = e.shieldVocab.hanzi.length;
    const shieldW = Math.max(30, 20 + hanziLen * 8);
    const shieldH = 38;

    // Shield shadow
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.moveTo(2, -shieldH * 0.4);
    ctx.bezierCurveTo(shieldW * 0.52, -shieldH * 0.4, shieldW * 0.52, shieldH * 0.1, shieldW * 0.52, shieldH * 0.1);
    ctx.bezierCurveTo(shieldW * 0.52, shieldH * 0.35, shieldW * 0.15, shieldH * 0.5, 2, shieldH * 0.55);
    ctx.bezierCurveTo(-shieldW * 0.13, shieldH * 0.5, -shieldW * 0.48, shieldH * 0.35, -shieldW * 0.48, shieldH * 0.1);
    ctx.bezierCurveTo(-shieldW * 0.48, -shieldH * 0.08, -shieldW * 0.48, -shieldH * 0.4, 2, -shieldH * 0.4);
    ctx.closePath();
    ctx.fill();

    // Shield shape
    ctx.beginPath();
    ctx.moveTo(0, -shieldH * 0.4);
    ctx.bezierCurveTo(shieldW * 0.5, -shieldH * 0.4, shieldW * 0.5, -shieldH * 0.06, shieldW * 0.5, shieldH * 0.1);
    ctx.bezierCurveTo(shieldW * 0.5, shieldH * 0.34, shieldW * 0.15, shieldH * 0.48, 0, shieldH * 0.54);
    ctx.bezierCurveTo(-shieldW * 0.15, shieldH * 0.48, -shieldW * 0.5, shieldH * 0.34, -shieldW * 0.5, shieldH * 0.1);
    ctx.bezierCurveTo(-shieldW * 0.5, -shieldH * 0.06, -shieldW * 0.5, -shieldH * 0.4, 0, -shieldH * 0.4);
    ctx.closePath();

    // Shield base color
    ctx.fillStyle = '#4a3c2e';
    ctx.fill();

    // Inner gradient
    const grad = ctx.createRadialGradient(-shieldW * 0.12, -shieldH * 0.1, 0, 0, 0, shieldW * 0.5);
    grad.addColorStop(0, 'rgba(140,120,90,0.5)');
    grad.addColorStop(0.5, 'rgba(80,65,45,0.3)');
    grad.addColorStop(1, 'rgba(30,25,20,0.4)');
    ctx.fillStyle = grad;
    ctx.fill();

    // Shield border
    ctx.strokeStyle = '#2a2420';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Hanzi text (WHITE) — scale down for longer terms
    const fontSize = hanziLen <= 2 ? Math.max(16, Math.min(20, shieldW * 0.5)) : hanziLen === 3 ? 12 : 10;
    ctx.font = `bold ${fontSize}px "Noto Serif SC", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillText(e.shieldVocab.hanzi, 1, 1);

    ctx.fillStyle = '#ffffff';
    ctx.fillText(e.shieldVocab.hanzi, 0, 0);

    ctx.restore();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }
};

// ============================================================
// CHINESE MASTER — divine encounter figure
// ============================================================
const drawChineseMaster = (ctx, me, frame, skills) => {
  const { masterX: x, masterY: baseY, phase, currentHanziIdx, hanziTimer } = me;
  ctx.save();

  // === GOLDEN AURA (layered, pulsing) ===
  const auraPulse = 0.6 + Math.sin(frame * 0.03) * 0.15;
  const auraPulse2 = 0.4 + Math.sin(frame * 0.02 + 1) * 0.1;
  // Outer soft aura
  const auraGrad = ctx.createRadialGradient(x, baseY + 25, 10, x, baseY + 25, 110);
  auraGrad.addColorStop(0, `rgba(201,162,39,${auraPulse * 0.3})`);
  auraGrad.addColorStop(0.4, `rgba(201,162,39,${auraPulse * 0.12})`);
  auraGrad.addColorStop(0.7, `rgba(180,140,30,${auraPulse2 * 0.06})`);
  auraGrad.addColorStop(1, 'rgba(201,162,39,0)');
  ctx.fillStyle = auraGrad;
  ctx.beginPath();
  ctx.arc(x, baseY + 25, 110, 0, Math.PI * 2);
  ctx.fill();
  // Inner bright core
  const coreGrad = ctx.createRadialGradient(x, baseY + 20, 0, x, baseY + 20, 45);
  coreGrad.addColorStop(0, `rgba(255,240,180,${auraPulse * 0.15})`);
  coreGrad.addColorStop(1, 'rgba(255,240,180,0)');
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(x, baseY + 20, 45, 0, Math.PI * 2);
  ctx.fill();

  const bob = Math.sin(frame * 0.02) * 4;
  const my = baseY + bob;
  const sway = Math.sin(frame * 0.015) * 3;
  const breathe = Math.sin(frame * 0.04) * 1.5;

  // === FEET (peeking below robe) ===
  ctx.fillStyle = '#c9b896';
  ctx.fillRect(x - 8, my + 68, 7, 4);
  ctx.fillRect(x + 1, my + 68, 7, 4);
  // Sandal straps
  ctx.strokeStyle = 'rgba(100,80,50,0.6)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(x - 7, my + 69); ctx.lineTo(x - 4, my + 70);
  ctx.moveTo(x + 2, my + 69); ctx.lineTo(x + 5, my + 70);
  ctx.stroke();

  // === OUTER ROBE (flowing, layered ink-wash) ===
  // Back robe layer (slightly wider, creates depth)
  ctx.fillStyle = 'rgba(220,210,190,0.5)';
  ctx.beginPath();
  ctx.moveTo(x - 2, my - 18);
  ctx.quadraticCurveTo(x - 38 + sway * 0.5, my + 20, x - 42 + sway, my + 72);
  ctx.lineTo(x + 42 - sway, my + 72);
  ctx.quadraticCurveTo(x + 38 - sway * 0.5, my + 20, x + 2, my - 18);
  ctx.closePath();
  ctx.fill();

  // Main outer robe
  ctx.fillStyle = 'rgba(248,238,220,0.95)';
  ctx.beginPath();
  ctx.moveTo(x, my - 20);
  ctx.quadraticCurveTo(x - 32, my + 5, x - 38 + sway, my + 70);
  ctx.lineTo(x + 38 - sway, my + 70);
  ctx.quadraticCurveTo(x + 32, my + 5, x, my - 20);
  ctx.closePath();
  ctx.fill();

  // Ink outline with varying thickness (ink-wash style)
  ctx.strokeStyle = 'rgba(60,45,30,0.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x, my - 20);
  ctx.quadraticCurveTo(x - 32, my + 5, x - 38 + sway, my + 70);
  ctx.stroke();
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(x, my - 20);
  ctx.quadraticCurveTo(x + 32, my + 5, x + 38 - sway, my + 70);
  ctx.stroke();
  // Bottom hem
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x - 38 + sway, my + 70);
  ctx.lineTo(x + 38 - sway, my + 70);
  ctx.stroke();

  // Robe hem decorative border
  ctx.fillStyle = 'rgba(160,130,80,0.15)';
  ctx.fillRect(x - 36 + sway, my + 64, 72 - sway * 2, 6);
  ctx.strokeStyle = 'rgba(160,130,80,0.3)';
  ctx.lineWidth = 0.5;
  for (let i = 0; i < 5; i++) {
    const hx = x - 30 + i * 15;
    ctx.beginPath(); ctx.moveTo(hx, my + 65); ctx.lineTo(hx + 4, my + 69); ctx.stroke();
  }

  // === INNER ROBE (darker silk undergarment) ===
  ctx.fillStyle = 'rgba(140,115,80,0.25)';
  ctx.beginPath();
  ctx.moveTo(x - 6, my - 12);
  ctx.lineTo(x + 6, my - 12);
  ctx.lineTo(x + 16, my + 66);
  ctx.lineTo(x - 16, my + 66);
  ctx.closePath();
  ctx.fill();
  // Center fold line
  ctx.strokeStyle = 'rgba(100,80,50,0.3)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(x, my - 10); ctx.lineTo(x, my + 64);
  ctx.stroke();

  // Cross-collar (V-neck fold, traditional hanfu)
  ctx.strokeStyle = 'rgba(80,60,40,0.5)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x - 8, my - 16); ctx.lineTo(x, my + 5); ctx.lineTo(x + 8, my - 16);
  ctx.stroke();
  // Second collar line (double-layered)
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(x - 11, my - 16); ctx.lineTo(x, my + 10); ctx.lineTo(x + 11, my - 16);
  ctx.stroke();

  // === SASH / BELT ===
  ctx.fillStyle = 'rgba(160,120,50,0.7)';
  ctx.fillRect(x - 22, my + 18, 44, 5);
  // Sash knot (ornamental)
  ctx.fillStyle = 'rgba(180,140,60,0.8)';
  ctx.beginPath();
  ctx.ellipse(x + 18, my + 20, 5, 4, 0.2, 0, Math.PI * 2);
  ctx.fill();
  // Sash tassels
  ctx.strokeStyle = 'rgba(160,120,50,0.5)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x + 20, my + 23); ctx.quadraticCurveTo(x + 22 + sway * 0.5, my + 38, x + 18 + sway, my + 48);
  ctx.moveTo(x + 22, my + 23); ctx.quadraticCurveTo(x + 25 + sway * 0.3, my + 40, x + 21 + sway, my + 50);
  ctx.stroke();

  // Robe fold lines (ink-wash texture)
  ctx.strokeStyle = 'rgba(80,60,40,0.18)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  // Left fold
  ctx.moveTo(x - 15, my + 10); ctx.quadraticCurveTo(x - 22 + sway * 0.3, my + 35, x - 26 + sway * 0.6, my + 58);
  // Right fold
  ctx.moveTo(x + 15, my + 10); ctx.quadraticCurveTo(x + 22 - sway * 0.3, my + 35, x + 26 - sway * 0.6, my + 58);
  // Center drape
  ctx.moveTo(x - 8, my + 25); ctx.quadraticCurveTo(x - 5, my + 45, x - 10, my + 65);
  ctx.moveTo(x + 8, my + 25); ctx.quadraticCurveTo(x + 5, my + 45, x + 10, my + 65);
  ctx.stroke();

  // === SLEEVES (wide, flowing, layered) ===
  // Left sleeve outer
  ctx.fillStyle = 'rgba(245,235,218,0.9)';
  ctx.beginPath();
  ctx.moveTo(x - 18, my - 5 + breathe);
  ctx.quadraticCurveTo(x - 48 + sway, my + 20, x - 44 + sway * 1.5, my + 50);
  ctx.quadraticCurveTo(x - 38 + sway, my + 42, x - 22, my + 15);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,45,30,0.4)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Left sleeve inner fold
  ctx.strokeStyle = 'rgba(80,60,40,0.2)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(x - 22, my + 2); ctx.quadraticCurveTo(x - 40 + sway, my + 22, x - 38 + sway, my + 42);
  ctx.stroke();

  // Right sleeve outer
  ctx.fillStyle = 'rgba(245,235,218,0.9)';
  ctx.beginPath();
  ctx.moveTo(x + 18, my - 5 + breathe);
  ctx.quadraticCurveTo(x + 48 - sway, my + 20, x + 44 - sway * 1.5, my + 50);
  ctx.quadraticCurveTo(x + 38 - sway, my + 42, x + 22, my + 15);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,45,30,0.4)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Right sleeve inner fold
  ctx.strokeStyle = 'rgba(80,60,40,0.2)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(x + 22, my + 2); ctx.quadraticCurveTo(x + 40 - sway, my + 22, x + 38 - sway, my + 42);
  ctx.stroke();

  // Sleeve cuff trim (silk border)
  ctx.strokeStyle = 'rgba(160,130,70,0.4)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x - 44 + sway * 1.5, my + 50); ctx.quadraticCurveTo(x - 38 + sway, my + 46, x - 22, my + 15);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + 44 - sway * 1.5, my + 50); ctx.quadraticCurveTo(x + 38 - sway, my + 46, x + 22, my + 15);
  ctx.stroke();

  // === HANDS (aged, detailed) ===
  // Left hand (emerging from sleeve)
  ctx.fillStyle = '#e8d0aa';
  ctx.beginPath();
  ctx.moveTo(x - 40 + sway * 1.2, my + 42);
  ctx.lineTo(x - 38 + sway, my + 48);
  ctx.lineTo(x - 42 + sway * 1.3, my + 50);
  ctx.lineTo(x - 44 + sway * 1.5, my + 47);
  ctx.closePath();
  ctx.fill();
  // Right hand
  ctx.beginPath();
  ctx.moveTo(x + 40 - sway * 1.2, my + 42);
  ctx.lineTo(x + 38 - sway, my + 48);
  ctx.lineTo(x + 42 - sway * 1.3, my + 50);
  ctx.lineTo(x + 44 - sway * 1.5, my + 47);
  ctx.closePath();
  ctx.fill();

  // === STAFF (gnarled wood with jade tip) ===
  const staffX = x + 40 - sway * 1.2;
  const staffTop = my - 55;
  const staffBot = my + 68;
  // Wood shaft (slightly curved)
  ctx.strokeStyle = '#8B7355';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(staffX, staffTop);
  ctx.quadraticCurveTo(staffX + 2, my + 10, staffX - 1, staffBot);
  ctx.stroke();
  // Wood grain
  ctx.strokeStyle = 'rgba(100,80,55,0.4)';
  ctx.lineWidth = 0.6;
  for (let sy = staffTop + 10; sy < staffBot - 10; sy += 14) {
    ctx.beginPath();
    ctx.moveTo(staffX - 1, sy); ctx.quadraticCurveTo(staffX + 2, sy + 6, staffX, sy + 12);
    ctx.stroke();
  }
  // Jade orb at top
  const jadeGrad = ctx.createRadialGradient(staffX, staffTop, 0, staffX, staffTop, 7);
  jadeGrad.addColorStop(0, '#90d4a0');
  jadeGrad.addColorStop(0.6, '#5aaa6a');
  jadeGrad.addColorStop(1, '#3a7a4a');
  ctx.fillStyle = jadeGrad;
  ctx.beginPath();
  ctx.arc(staffX, staffTop, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,80,50,0.6)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  // Jade glow
  ctx.fillStyle = `rgba(150,220,170,${0.15 + Math.sin(frame * 0.05) * 0.08})`;
  ctx.beginPath();
  ctx.arc(staffX, staffTop, 10, 0, Math.PI * 2);
  ctx.fill();
  // Gold ring mounting
  ctx.strokeStyle = INK.gold;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(staffX, staffTop + 7, 3.5, 0, Math.PI * 2);
  ctx.stroke();

  // === PRAYER BEADS (around neck, hanging) ===
  ctx.strokeStyle = 'rgba(120,80,40,0.5)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(x - 10, my - 14); ctx.quadraticCurveTo(x, my + 2, x + 10, my - 14);
  ctx.stroke();
  // Individual beads
  const beadColors = ['#c9a855', '#b8944a', '#d4b86a', '#a38040'];
  for (let i = 0; i < 8; i++) {
    const bt = i / 7;
    const bx2 = x - 10 + bt * 20;
    const by2 = my - 14 + Math.sin(bt * Math.PI) * 16;
    ctx.fillStyle = beadColors[i % beadColors.length];
    ctx.beginPath();
    ctx.arc(bx2, by2, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Center pendant (jade)
  ctx.fillStyle = '#6aaa7a';
  ctx.beginPath();
  ctx.arc(x, my + 2, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,100,70,0.5)';
  ctx.lineWidth = 0.6;
  ctx.stroke();

  // === NECK ===
  ctx.fillStyle = '#e8d0aa';
  ctx.fillRect(x - 4, my - 20, 8, 6);

  // === HEAD (detailed, weathered) ===
  // Head shape
  ctx.fillStyle = '#edd8b8';
  ctx.beginPath();
  ctx.ellipse(x, my - 30, 14, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,45,30,0.35)';
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // Forehead wrinkles (wisdom lines)
  ctx.strokeStyle = 'rgba(80,60,40,0.2)';
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(x - 8, my - 38); ctx.quadraticCurveTo(x, my - 39, x + 8, my - 38);
  ctx.moveTo(x - 7, my - 36); ctx.quadraticCurveTo(x, my - 37, x + 7, my - 36);
  ctx.stroke();

  // Eyebrows (long, white, wispy — sage-like)
  ctx.strokeStyle = 'rgba(220,215,200,0.8)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(x - 10, my - 34); ctx.quadraticCurveTo(x - 6, my - 36, x - 2, my - 34);
  ctx.moveTo(x + 10, my - 34); ctx.quadraticCurveTo(x + 6, my - 36, x + 2, my - 34);
  ctx.stroke();
  // Eyebrow tips extending (long sage eyebrows)
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(x - 10, my - 34); ctx.lineTo(x - 15, my - 32);
  ctx.moveTo(x + 10, my - 34); ctx.lineTo(x + 15, my - 32);
  ctx.stroke();

  // Eyes (serene, half-closed, detailed)
  // Eyelids
  ctx.fillStyle = 'rgba(200,180,150,0.5)';
  ctx.beginPath();
  ctx.ellipse(x - 5, my - 31, 4, 2.5, 0, Math.PI, 0);
  ctx.ellipse(x + 5, my - 31, 4, 2.5, 0, Math.PI, 0);
  ctx.fill();
  // Irises (dark, wise)
  ctx.fillStyle = 'rgba(30,20,15,0.75)';
  ctx.beginPath();
  ctx.ellipse(x - 5, my - 30.5, 2.5, 1.2, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 5, my - 30.5, 2.5, 1.2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Eye lines (eyeliner / age lines)
  ctx.strokeStyle = 'rgba(60,40,25,0.4)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(x - 8, my - 31); ctx.quadraticCurveTo(x - 5, my - 33, x - 2, my - 31);
  ctx.moveTo(x + 8, my - 31); ctx.quadraticCurveTo(x + 5, my - 33, x + 2, my - 31);
  ctx.stroke();
  // Crow's feet
  ctx.lineWidth = 0.4;
  ctx.beginPath();
  ctx.moveTo(x - 9, my - 32); ctx.lineTo(x - 11, my - 34);
  ctx.moveTo(x - 9, my - 31); ctx.lineTo(x - 12, my - 31);
  ctx.moveTo(x + 9, my - 32); ctx.lineTo(x + 11, my - 34);
  ctx.moveTo(x + 9, my - 31); ctx.lineTo(x + 12, my - 31);
  ctx.stroke();

  // Nose (defined, aged)
  ctx.strokeStyle = 'rgba(80,55,35,0.4)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(x, my - 29); ctx.quadraticCurveTo(x + 1, my - 24, x, my - 22);
  ctx.stroke();
  // Nostrils
  ctx.fillStyle = 'rgba(80,55,35,0.2)';
  ctx.beginPath();
  ctx.arc(x - 2, my - 22, 1, 0, Math.PI * 2);
  ctx.arc(x + 2, my - 22, 1, 0, Math.PI * 2);
  ctx.fill();

  // Mouth (thin, serene smile)
  ctx.strokeStyle = 'rgba(140,90,70,0.45)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(x - 4, my - 19); ctx.quadraticCurveTo(x, my - 17.5, x + 4, my - 19);
  ctx.stroke();
  // Smile lines
  ctx.strokeStyle = 'rgba(100,70,50,0.2)';
  ctx.lineWidth = 0.4;
  ctx.beginPath();
  ctx.moveTo(x - 5, my - 20); ctx.lineTo(x - 6, my - 22);
  ctx.moveTo(x + 5, my - 20); ctx.lineTo(x + 6, my - 22);
  ctx.stroke();

  // === HAIR (white/silver, traditional topknot) ===
  // Hair base (receding, swept back)
  ctx.fillStyle = 'rgba(230,225,215,0.9)';
  ctx.beginPath();
  ctx.moveTo(x - 13, my - 34);
  ctx.quadraticCurveTo(x - 12, my - 46, x, my - 48);
  ctx.quadraticCurveTo(x + 12, my - 46, x + 13, my - 34);
  ctx.closePath();
  ctx.fill();
  // Side hair (wisps behind ears)
  ctx.strokeStyle = 'rgba(210,205,195,0.6)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x - 13, my - 30); ctx.quadraticCurveTo(x - 16, my - 22, x - 14, my - 14);
  ctx.moveTo(x + 13, my - 30); ctx.quadraticCurveTo(x + 16, my - 22, x + 14, my - 14);
  ctx.stroke();

  // Topknot
  ctx.fillStyle = 'rgba(220,215,205,0.9)';
  ctx.beginPath();
  ctx.ellipse(x, my - 50, 5, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(80,60,40,0.3)';
  ctx.lineWidth = 0.6;
  ctx.stroke();
  // Topknot wrapping
  ctx.strokeStyle = 'rgba(80,60,40,0.4)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(x - 4, my - 48); ctx.lineTo(x + 4, my - 48);
  ctx.moveTo(x - 3, my - 46); ctx.lineTo(x + 3, my - 46);
  ctx.stroke();

  // Gold hair pin (ornate)
  ctx.strokeStyle = INK.gold;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(x - 9, my - 50); ctx.lineTo(x + 9, my - 50);
  ctx.stroke();
  // Pin end ornament (tiny circle)
  ctx.fillStyle = INK.gold;
  ctx.beginPath();
  ctx.arc(x - 9, my - 50, 1.5, 0, Math.PI * 2);
  ctx.arc(x + 9, my - 50, 1.5, 0, Math.PI * 2);
  ctx.fill();

  // === LONG BEARD (flowing, layered strands) ===
  ctx.fillStyle = 'rgba(240,238,232,0.92)';
  ctx.beginPath();
  ctx.moveTo(x - 6, my - 18);
  ctx.quadraticCurveTo(x - 8, my + 5, x - 6, my + 25 + bob * 0.3);
  ctx.quadraticCurveTo(x - 3, my + 42 + bob * 0.5, x, my + 45 + bob * 0.5);
  ctx.quadraticCurveTo(x + 3, my + 42 + bob * 0.5, x + 6, my + 25 + bob * 0.3);
  ctx.quadraticCurveTo(x + 8, my + 5, x + 6, my - 18);
  ctx.closePath();
  ctx.fill();
  // Beard strand lines
  ctx.strokeStyle = 'rgba(190,185,175,0.3)';
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(x - 3, my - 16); ctx.quadraticCurveTo(x - 4, my + 15, x - 2, my + 40 + bob * 0.4);
  ctx.moveTo(x, my - 16); ctx.lineTo(x, my + 44 + bob * 0.5);
  ctx.moveTo(x + 3, my - 16); ctx.quadraticCurveTo(x + 4, my + 15, x + 2, my + 40 + bob * 0.4);
  ctx.stroke();
  // Mustache (long, wispy, drooping)
  ctx.fillStyle = 'rgba(235,230,220,0.85)';
  ctx.beginPath();
  ctx.moveTo(x - 2, my - 20);
  ctx.quadraticCurveTo(x - 10, my - 15, x - 14 + sway * 0.3, my - 6);
  ctx.quadraticCurveTo(x - 8, my - 12, x - 2, my - 17);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 2, my - 20);
  ctx.quadraticCurveTo(x + 10, my - 15, x + 14 - sway * 0.3, my - 6);
  ctx.quadraticCurveTo(x + 8, my - 12, x + 2, my - 17);
  ctx.closePath();
  ctx.fill();

  // === EARS ===
  ctx.fillStyle = '#e0c8a8';
  ctx.beginPath();
  ctx.ellipse(x - 14, my - 28, 3, 5, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x + 14, my - 28, 3, 5, 0.15, 0, Math.PI * 2);
  ctx.fill();
  // Long earlobes (sign of wisdom in Chinese art)
  ctx.fillStyle = '#dcc4a4';
  ctx.beginPath();
  ctx.ellipse(x - 14, my - 22, 2, 4, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x + 14, my - 22, 2, 4, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // === HANZI DISPLAY (during testing phase — user sees hanzi, picks correct skill/pronunciation) ===
  if (phase === 'testing' && currentHanziIdx >= 0 && currentHanziIdx < 4 && skills[currentHanziIdx]) {
    const hanziY = my - 80;
    const hanzi = skills[currentHanziIdx].vocab.hanzi;

    // Ink scroll background behind hanzi — scale for longer terms
    ctx.fillStyle = 'rgba(255,250,235,0.85)';
    const mHanziLen = hanzi.length;
    const scrollW = mHanziLen <= 2 ? 56 : Math.max(56, 24 + mHanziLen * 20);
    const scrollH = 56;
    ctx.fillRect(x - scrollW / 2, hanziY - scrollH / 2, scrollW, scrollH);
    // Scroll border
    ctx.strokeStyle = 'rgba(120,90,50,0.6)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x - scrollW / 2, hanziY - scrollH / 2, scrollW, scrollH);
    // Scroll roll tops/bottoms
    ctx.fillStyle = 'rgba(160,130,80,0.7)';
    ctx.fillRect(x - scrollW / 2 - 3, hanziY - scrollH / 2 - 3, scrollW + 6, 5);
    ctx.fillRect(x - scrollW / 2 - 3, hanziY + scrollH / 2 - 2, scrollW + 6, 5);

    // Golden glow behind hanzi
    const glowR = Math.max(35, scrollW / 2 + 7);
    const hGlow = ctx.createRadialGradient(x, hanziY, 0, x, hanziY, glowR);
    hGlow.addColorStop(0, 'rgba(255,215,0,0.35)');
    hGlow.addColorStop(1, 'rgba(255,215,0,0)');
    ctx.fillStyle = hGlow;
    ctx.beginPath();
    ctx.arc(x, hanziY, glowR, 0, Math.PI * 2);
    ctx.fill();

    // Hanzi character (clean style with soft outline for readability)
    const mFontSize = mHanziLen <= 1 ? 36 : mHanziLen === 2 ? 30 : mHanziLen === 3 ? 22 : 18;
    ctx.font = `${mFontSize}px "Noto Serif SC", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.strokeText(hanzi, x, hanziY);
    ctx.fillStyle = '#1a0a00';
    ctx.fillText(hanzi, x, hanziY);

    // Circular countdown arc
    if (hanziTimer > 0) {
      const ratio = hanziTimer / MASTER_ENCOUNTER.HANZI_TIMER;
      ctx.strokeStyle = ratio > 0.25 ? '#FFD700' : '#ef4444';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, hanziY, scrollW / 2 + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio, false);
      ctx.stroke();
    }

    // Progress dots (which hanzi completed)
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i < currentHanziIdx ? '#22c55e' : (i === currentHanziIdx ? '#FFD700' : 'rgba(255,255,255,0.3)');
      ctx.beginPath();
      ctx.arc(x - 15 + i * 10, hanziY + scrollH / 2 + 16, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  // === REJUVENATION POTION (drops from master to player) ===
  if (phase === 'result_success' || phase === 'potion_drop' || phase === 'drinking') {
    const potionData = me.potionDrop || {};
    const potX = potionData.x || x;
    const potY = potionData.y || (my - 60);
    const potAlpha = phase === 'drinking' ? Math.max(0, 1 - me.timer / 30) : 1;

    if (potAlpha > 0.01) {
      ctx.globalAlpha = potAlpha;
      // Red potion glow
      const pulse = Math.sin(frame * 0.1) * 4;
      const pGlow = ctx.createRadialGradient(potX, potY, 0, potX, potY, 22 + pulse);
      pGlow.addColorStop(0, 'rgba(255,40,40,0.6)');
      pGlow.addColorStop(0.5, 'rgba(200,0,0,0.2)');
      pGlow.addColorStop(1, 'rgba(255,0,0,0)');
      ctx.fillStyle = pGlow;
      ctx.beginPath();
      ctx.arc(potX, potY, 22 + pulse, 0, Math.PI * 2);
      ctx.fill();

      // Potion bottle body (rounded flask)
      ctx.fillStyle = '#cc0000';
      ctx.beginPath();
      ctx.moveTo(potX - 3, potY - 10);
      ctx.lineTo(potX - 9, potY);
      ctx.quadraticCurveTo(potX - 10, potY + 13, potX, potY + 15);
      ctx.quadraticCurveTo(potX + 10, potY + 13, potX + 9, potY);
      ctx.lineTo(potX + 3, potY - 10);
      ctx.closePath();
      ctx.fill();
      // Glass highlight
      ctx.fillStyle = 'rgba(255,120,120,0.45)';
      ctx.beginPath();
      ctx.ellipse(potX - 3, potY + 3, 3, 5, -0.3, 0, Math.PI * 2);
      ctx.fill();
      // Neck
      ctx.fillStyle = '#990000';
      ctx.fillRect(potX - 3, potY - 15, 6, 6);
      // Cork
      ctx.fillStyle = '#b8944a';
      ctx.fillRect(potX - 4, potY - 17, 8, 3);
      // Liquid swirl
      ctx.strokeStyle = 'rgba(255,80,80,0.35)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(potX - 5, potY + 5);
      ctx.quadraticCurveTo(potX, potY - 2, potX + 5, potY + 5);
      ctx.stroke();

      // Sparkle trail (during drop)
      if (phase === 'potion_drop') {
        for (let i = 0; i < 3; i++) {
          const trailY = potY - 10 - i * 12;
          const trailAlpha = 0.6 - i * 0.2;
          ctx.fillStyle = `rgba(255,200,100,${trailAlpha})`;
          ctx.beginPath();
          ctx.arc(potX + Math.sin(frame * 0.15 + i) * 4, trailY, 1.5 - i * 0.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }
  }

  // === DISAPPOINTMENT (fail phase) ===
  if (phase === 'result_fail') {
    // Dark mist around master
    ctx.globalAlpha = 0.35;
    const failGrad = ctx.createRadialGradient(x, my + 15, 5, x, my + 15, 55);
    failGrad.addColorStop(0, 'rgba(40,30,50,0.4)');
    failGrad.addColorStop(1, 'rgba(40,30,50,0)');
    ctx.fillStyle = failGrad;
    ctx.beginPath();
    ctx.arc(x, my + 15, 55, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Shake head subtly (modify eye position)
    const headShake = Math.sin(me.timer * 0.3) * 2;
    ctx.fillStyle = 'rgba(30,20,15,0.75)';
    ctx.beginPath();
    ctx.ellipse(x - 5 + headShake, my - 30.5, 2.5, 0.8, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 5 + headShake, my - 30.5, 2.5, 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // === MASTER SPEECH BUBBLE (only after fully visible, and early testing) ===
  const masterSpeechStart = MASTER_ENCOUNTER.MASTER_SPEECH_FRAME;
  if ((phase === 'descending' && me.timer >= masterSpeechStart) || (phase === 'testing' && me.timer < 180)) {
    const bubbleText = 'Read the ancient signs, and prove';
    const bubbleText2 = 'thy knowledge worthy of reward.';
    const bx = x + 55, by = my - 50;
    const bw = 185, bh = 44;
    const fadeIn = phase === 'descending' ? Math.min(1, (me.timer - masterSpeechStart) / 30) : 1;
    const fadeOut = (phase === 'testing' && me.timer > 120) ? 1 - (me.timer - 120) / 60 : 1;
    ctx.globalAlpha = fadeIn * fadeOut;
    // Bubble background (parchment)
    ctx.fillStyle = 'rgba(255,252,240,0.94)';
    ctx.beginPath();
    const r = 8;
    ctx.moveTo(bx - bw / 2 + r, by - bh / 2);
    ctx.lineTo(bx + bw / 2 - r, by - bh / 2);
    ctx.quadraticCurveTo(bx + bw / 2, by - bh / 2, bx + bw / 2, by - bh / 2 + r);
    ctx.lineTo(bx + bw / 2, by + bh / 2 - r);
    ctx.quadraticCurveTo(bx + bw / 2, by + bh / 2, bx + bw / 2 - r, by + bh / 2);
    ctx.lineTo(bx - bw / 2 + r, by + bh / 2);
    ctx.quadraticCurveTo(bx - bw / 2, by + bh / 2, bx - bw / 2, by + bh / 2 - r);
    ctx.lineTo(bx - bw / 2, by - bh / 2 + r);
    ctx.quadraticCurveTo(bx - bw / 2, by - bh / 2, bx - bw / 2 + r, by - bh / 2);
    ctx.closePath();
    ctx.fill();
    // Tail pointing to master
    ctx.beginPath();
    ctx.moveTo(bx - bw / 2 + 10, by + bh / 2);
    ctx.lineTo(bx - bw / 2 - 10, by + bh / 2 + 14);
    ctx.lineTo(bx - bw / 2 + 28, by + bh / 2);
    ctx.closePath();
    ctx.fill();
    // Border
    ctx.strokeStyle = 'rgba(140,120,80,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // Text
    ctx.fillStyle = '#3a2a1a';
    ctx.font = 'italic 10px "Noto Serif SC", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(bubbleText, bx, by - 7);
    ctx.fillText(bubbleText2, bx, by + 7);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.globalAlpha = 1;
  }

  ctx.restore();
};

const drawScroll = (ctx, s, frame) => {
  // Safety check - don't draw if no hanzi
  if (!s.hanzi) return;

  const bob = Math.sin(frame * 0.05 + s.x) * 3;
  const sx = s.x;
  const sy = s.y + bob;

  // Dynamic width based on hanzi length (wider for longer text)
  const hanziLen = s.hanzi.length;
  const scrollW = Math.max(44, 26 + hanziLen * 18);  // Min 44px, grows with hanzi
  const scrollH = 38;  // Taller for better visibility
  const centerX = sx + scrollW / 2;

  // Simple golden glow (centered)
  ctx.fillStyle = 'rgba(255,215,0,0.25)';
  ctx.beginPath();
  ctx.arc(centerX, sy + scrollH / 2, scrollW / 2 + 8, 0, Math.PI * 2);
  ctx.fill();

  // Clean white paper background for readability
  ctx.fillStyle = '#fff';
  ctx.fillRect(sx + 2, sy + 4, scrollW - 4, scrollH - 4);

  // Simple red border
  ctx.strokeStyle = '#c0392b';
  ctx.lineWidth = 2;
  ctx.strokeRect(sx + 2, sy + 4, scrollW - 4, scrollH - 4);

  // Top and bottom rods (full width)
  ctx.fillStyle = '#8B4513';
  ctx.fillRect(sx, sy + 2, scrollW, 4);
  ctx.fillRect(sx, sy + scrollH - 2, scrollW, 4);

  // Hanzi character - high contrast black on white (centered both horizontally and vertically)
  const hanziFontSize = hanziLen <= 2 ? 18 : hanziLen === 3 ? 14 : 12;
  ctx.fillStyle = '#1a1a2e';
  ctx.font = `bold ${hanziFontSize}px serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(s.hanzi, centerX, sy + scrollH / 2 + 2);  // +2 accounts for rod offset
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';  // Reset to default
};

// ============================================================
// ELEMENT-SPECIFIC SKILL SPAWNING
// ============================================================
// Returns array of projectiles to push (empty for stone AOE which is instant)
// onKill: optional callback(enemy) for handling kill events
const spawnElementSkill = (s, skill, idx, chargeLevel, size, damage, speed, onKill) => {
  const elem = skill.element;
  const cx = s.px + s.pw / 2, cy = s.py + s.ph / 2;

  if (elem.id === 'stone') {
    // === STONE: AOE QUAKE — instant damage around player, no projectile ===
    const radius = (105 + chargeLevel * 44) * size; // 75% larger AOE
    screenShake.add(16 + chargeLevel * 6, 20 + chargeLevel * 7);
    // Dense brown dust ring particles — more and bigger for visibility
    const dustCount = 28 + chargeLevel * 10;
    for (let i = 0; i < dustCount; i++) {
      const angle = (i / dustCount) * Math.PI * 2;
      const dist = radius * (0.3 + Math.random() * 0.7);
      particles.spawn('dust', cx + Math.cos(angle) * dist, s.py + s.ph, {
        vx: Math.cos(angle) * (3 + Math.random() * 3),
        vy: -2 - Math.random() * 4,
        color: '#8b7355',
        count: 1,
        size: 5 + Math.random() * 4,
      });
    }
    // Heavy rock debris — many more chunks flying
    const debrisCount = 14 + chargeLevel * 5;
    for (let i = 0; i < debrisCount; i++) {
      particles.spawn('spark', cx + (Math.random() - 0.5) * radius * 1.4, s.py + s.ph - Math.random() * 25, {
        vx: (Math.random() - 0.5) * 7,
        vy: -4 - Math.random() * 7,
        color: ['#7a6644', '#665533', '#998877', '#b09060'][Math.floor(Math.random() * 4)],
        life: 40 + Math.random() * 25,
      });
    }
    // Damage nearby enemies
    s.enemies.forEach(e => {
      if (e.hp <= 0 || e.dying) return;
      const ex = e.x + e.w / 2, ey = e.y + e.h / 2;
      const dist = Math.sqrt((ex - cx) ** 2 + (ey - cy) ** 2);
      if (dist < radius) {
        if (e.shieldActive && idx === e.shieldSkillIdx) {
          e.shieldActive = false;
          e.shieldCooldown = 600;
          playSound('shield_break');
          if (e.shieldVocab?.hanzi) speakChinese(e.shieldVocab.hanzi);
        }
        if (!e.shieldActive) {
          e.hp -= damage;
          e.stunned = STATUS_EFFECTS.stunned.duration; // Apply stone stun directly (module-level)
          spawnExplosion(ex, ey, elem.color, 0.5 + damage * 0.15);
          if (e.hp <= 0 && !e.dying) { e.dying = true; e.deathTimer = 45; if (onKill) onKill(e); }
        } else {
          playSound('shield_deflect');
          for (let j = 0; j < 4; j++) {
            particles.spawn('spark', ex, ey, {
              vx: (Math.random() - 0.5) * 3,
              vy: (Math.random() - 0.5) * 3,
            });
          }
        }
      }
    });
    // Create a visual-only "quake ring" projectile for the brown tint effect
    return [{ x: cx, y: s.py + s.ph, vx: 0, vy: 0, skillIdx: idx,
      element: elem, vocab: skill.vocab, life: 25, chargeLevel, size, damage: 0,
      type: 'quake_ring', radius }];
  }

  if (elem.id === 'lightning') {
    // === LIGHTNING: Wide cone of bolts ===
    const boltCount = 3 + chargeLevel * 2; // 5/7/9 bolts
    const coneHalf = Math.PI / 3.3; // ~55° half-angle (wide cone)
    const projs = [];
    for (let i = 0; i < boltCount; i++) {
      const angle = -coneHalf + (coneHalf * 2) * (i / (boltCount - 1));
      const spd = speed * (0.85 + Math.random() * 0.3);
      projs.push({
        x: cx, y: cy,
        vx: Math.cos(angle) * spd * s.facing,
        vy: Math.sin(angle) * spd,
        skillIdx: idx,
        element: elem, vocab: skill.vocab,
        life: 9999, // removed until off-screen or on hit
        chargeLevel, size: size * 0.8, damage: damage * 0.5,
        type: 'bolt',
      });
    }
    return projs;
  }

  if (elem.id === 'fire') {
    // === FIRE: Thrown flaming sword — fast, single-target impact ===
    return [{
      x: cx, y: cy,
      vx: s.facing * (speed + 4),
      skillIdx: idx,
      element: elem, vocab: skill.vocab,
      life: 9999, // removed until off-screen or on hit
      chargeLevel, size: size * 1.3, damage,
      type: 'sword',
    }];
  }

  if (elem.id === 'ice') {
    // === ICE: 3 homing stalactites targeting closest enemy ===
    const projs = [];
    for (let i = 0; i < 3; i++) {
      const spreadAngle = (i - 1) * 0.3; // -0.3, 0, +0.3 radians spread
      projs.push({
        x: cx, y: cy - 5 + i * 5,
        vx: s.facing * speed * 1.1 * Math.cos(spreadAngle),
        vy: speed * 1.1 * Math.sin(spreadAngle),
        skillIdx: idx,
        element: elem, vocab: skill.vocab,
        life: 9999, // removed until off-screen or on hit
        chargeLevel, size: size * 0.9, damage: damage * 0.6,
        type: 'homing', homingStrength: 0.18 + chargeLevel * 0.05,
        delay: i * 5, // Stagger launch by 5 frames each
      });
    }
    return projs;
  }

  // Fallback: generic projectile
  return [{
    x: cx, y: cy, vx: s.facing * speed, skillIdx: idx,
    element: elem, vocab: skill.vocab,
    life: 9999, chargeLevel, size, damage, // removed until off-screen or on hit
  }];
};

// Draw skill projectile with elemental brush stroke effects
const drawSkillProjectile = (ctx, proj, frame) => {
  // Skip rendering for delayed projectiles
  if (proj.delay && proj.delay > 0) return;

  const elem = proj.element;
  const x = proj.x, y = proj.y;
  const dir = (proj.vx > 0 ? 1 : proj.vx < 0 ? -1 : 1);
  const size = proj.size || 1;
  const chargeLevel = proj.chargeLevel || 1;

  // === QUAKE RING (stone AOE visual) — big, obvious ground-pound effect ===
  if (proj.type === 'quake_ring') {
    const progress = 1 - proj.life / 25;
    const ringR = proj.radius * (0.2 + progress * 0.8);
    const fadeAlpha = (1 - progress);
    ctx.save();

    // Bold filled shockwave (very visible brown/amber tint across the area)
    ctx.globalAlpha = fadeAlpha * 0.35;
    ctx.fillStyle = '#a08050';
    ctx.beginPath();
    ctx.ellipse(x, y, ringR, ringR * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();

    // Inner brighter core
    ctx.globalAlpha = fadeAlpha * 0.45;
    ctx.fillStyle = '#c0a060';
    ctx.beginPath();
    ctx.ellipse(x, y, ringR * 0.5, ringR * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Thick outer ring stroke
    ctx.globalAlpha = fadeAlpha * 0.7;
    ctx.strokeStyle = '#8b6914';
    ctx.lineWidth = 6 * fadeAlpha + 2;
    ctx.beginPath();
    ctx.ellipse(x, y, ringR, ringR * 0.35, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Second expanding ring (slightly behind)
    const ring2R = ringR * 0.75;
    ctx.globalAlpha = fadeAlpha * 0.4;
    ctx.strokeStyle = '#a08050';
    ctx.lineWidth = 3 * fadeAlpha + 1;
    ctx.beginPath();
    ctx.ellipse(x, y, ring2R, ring2R * 0.3, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Ground crack lines radiating outward
    ctx.globalAlpha = fadeAlpha * 0.6;
    ctx.strokeStyle = '#5a4020';
    ctx.lineWidth = 2;
    const crackCount = 8 + (proj.chargeLevel || 1) * 2;
    for (let i = 0; i < crackCount; i++) {
      const angle = (i / crackCount) * Math.PI * 2 + progress * 0.3;
      const len = ringR * (0.4 + progress * 0.5);
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(angle) * 8, y + Math.sin(angle) * 3);
      ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len * 0.35);
      ctx.stroke();
    }

    ctx.restore();
    return;
  }

  // === FIRE SWORD ===
  if (proj.type === 'sword') {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(proj.vx > 0 ? frame * 0.3 : Math.PI + frame * 0.3);
    ctx.scale(size, size);
    // Flame glow
    drawInkWash(ctx, 0, 0, 22, 'rgba(204,68,34,0.4)', 0.5);
    // Blade
    ctx.fillStyle = '#ddd';
    ctx.beginPath();
    ctx.moveTo(16, 0); ctx.lineTo(-2, -3.5); ctx.lineTo(-2, 3.5);
    ctx.closePath(); ctx.fill();
    // Blade edge highlight
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(16, 0); ctx.lineTo(4, -1.5); ctx.lineTo(4, 1.5);
    ctx.closePath(); ctx.fill();
    // Handle
    ctx.fillStyle = '#8b4513';
    ctx.fillRect(-8, -2.5, 7, 5);
    // Guard
    ctx.fillStyle = '#cc4422';
    ctx.fillRect(-2, -5, 3, 10);
    // Fire aura
    ctx.globalAlpha = 0.6 + Math.sin(frame * 0.5) * 0.2;
    ctx.fillStyle = '#ff6622';
    ctx.beginPath();
    ctx.arc(6, 0, 6 + Math.sin(frame * 0.8) * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Ember trail
    if (Math.random() < 0.5) {
      particles.spawn('ember', x - dir * 8, y + (Math.random() - 0.5) * 8, {
        vx: -dir * 2, vy: -1.5 - Math.random(), size: 3,
      });
    }
    return;
  }

  // === ICE HOMING STALACTITE (jagged icicle) ===
  if (proj.type === 'homing') {
    const angle = Math.atan2(proj.vy || 0, proj.vx);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(size, size);

    // Frost aura (pulsing)
    const frostPulse = 1 + Math.sin(frame * 0.2) * 0.15;
    ctx.globalAlpha = 0.35;
    drawInkWash(ctx, 0, 0, 25 * frostPulse, 'rgba(120,180,230,0.4)', 0.3);
    ctx.globalAlpha = 1;

    // Main icicle body — jagged elongated shape
    ctx.fillStyle = '#7bb8d8';
    ctx.beginPath();
    ctx.moveTo(20, 0);       // Sharp tip
    ctx.lineTo(12, -3);
    ctx.lineTo(8, -7);       // Upper jagged edge
    ctx.lineTo(2, -5);
    ctx.lineTo(-4, -8);      // Upper spike
    ctx.lineTo(-6, -5);
    ctx.lineTo(-10, -6);     // Back upper spike
    ctx.lineTo(-12, -3);
    ctx.lineTo(-12, 3);      // Base
    ctx.lineTo(-10, 6);      // Back lower spike
    ctx.lineTo(-6, 5);
    ctx.lineTo(-4, 8);       // Lower spike
    ctx.lineTo(2, 5);
    ctx.lineTo(8, 7);        // Lower jagged edge
    ctx.lineTo(12, 3);
    ctx.closePath();
    ctx.fill();

    // Inner crystalline highlight
    ctx.fillStyle = '#a8d8f0';
    ctx.beginPath();
    ctx.moveTo(17, 0);
    ctx.lineTo(8, -4);
    ctx.lineTo(0, -3);
    ctx.lineTo(-6, -4);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-6, 4);
    ctx.lineTo(0, 3);
    ctx.lineTo(8, 4);
    ctx.closePath();
    ctx.fill();

    // Bright core line
    ctx.strokeStyle = '#d4efff';
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.moveTo(-6, 0); ctx.lineTo(16, 0);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Tip gleam (bright white point)
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(18, 0, 2, 0, Math.PI * 2);
    ctx.fill();

    // Side crystal spikes
    ctx.fillStyle = '#9cc8e8';
    // Upper spike
    ctx.beginPath();
    ctx.moveTo(4, -6); ctx.lineTo(1, -12); ctx.lineTo(-1, -6);
    ctx.closePath(); ctx.fill();
    // Lower spike
    ctx.beginPath();
    ctx.moveTo(4, 6); ctx.lineTo(1, 12); ctx.lineTo(-1, 6);
    ctx.closePath(); ctx.fill();

    ctx.restore();

    // Frost trail — diamond-shaped ice crystals
    if (Math.random() < 0.5) {
      particles.spawn('frost', x, y, {
        vx: (Math.random() - 0.5) * 1.2, vy: 0.3 + Math.random() * 0.6, size: 4,
      });
    }
    // Extra small frost sparkle
    if (Math.random() < 0.3) {
      particles.spawn('frost', x + (Math.random() - 0.5) * 10 * size, y + (Math.random() - 0.5) * 10 * size, {
        vx: (Math.random() - 0.5) * 0.5, vy: (Math.random() - 0.5) * 0.5, size: 2,
      });
    }
    return;
  }

  // === LIGHTNING BOLT (branching electric bolt) ===
  if (proj.type === 'bolt') {
    const angle = Math.atan2(proj.vy || 0, proj.vx);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(size, size);

    // Electric aura (pulsing bright)
    const auraPulse = 1 + Math.sin(frame * 0.35) * 0.2;
    ctx.globalAlpha = 0.5;
    drawInkWash(ctx, 0, 0, 22 * auraPulse, 'rgba(255,255,120,0.5)', 0.4);
    ctx.globalAlpha = 1;

    // Frame-varying jitter for electric shimmer
    const t = frame * 1.5;
    const j = (i) => Math.sin(t + i * 2.7) * 3.5;

    // Main bolt trunk — thick yellow outer stroke
    ctx.strokeStyle = '#dddd44';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-16, j(0));
    ctx.lineTo(-8, -6 + j(1));
    ctx.lineTo(-1, 4 + j(2));
    ctx.lineTo(7, -5 + j(3));
    ctx.lineTo(14, 2 + j(4));
    ctx.lineTo(20, j(5) * 0.3);
    ctx.stroke();

    // White-hot core
    ctx.strokeStyle = '#ffffcc';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-14, j(0) * 0.5);
    ctx.lineTo(-6, -4 + j(1) * 0.5);
    ctx.lineTo(1, 3 + j(2) * 0.5);
    ctx.lineTo(8, -3 + j(3) * 0.5);
    ctx.lineTo(15, 1.5 + j(4) * 0.3);
    ctx.lineTo(20, 0);
    ctx.stroke();

    // Branch fork 1 (upper)
    ctx.strokeStyle = '#cccc44';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-1, 4 + j(2));
    ctx.lineTo(3, -8 + j(6));
    ctx.lineTo(9, -10 + j(7));
    ctx.stroke();
    // Branch fork 1 core
    ctx.strokeStyle = '#ffffaa';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 3 + j(2) * 0.5);
    ctx.lineTo(4, -6 + j(6) * 0.5);
    ctx.lineTo(9, -8 + j(7) * 0.3);
    ctx.stroke();

    // Branch fork 2 (lower)
    ctx.strokeStyle = '#cccc44';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(7, -5 + j(3));
    ctx.lineTo(10, 7 + j(8));
    ctx.lineTo(16, 9 + j(9));
    ctx.stroke();
    // Branch fork 2 core
    ctx.strokeStyle = '#ffffaa';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(8, -3 + j(3) * 0.5);
    ctx.lineTo(11, 5 + j(8) * 0.5);
    ctx.lineTo(16, 7 + j(9) * 0.3);
    ctx.stroke();

    // Micro-arcs between branches (crackling effect)
    ctx.strokeStyle = 'rgba(255,255,200,0.6)';
    ctx.lineWidth = 1;
    if (Math.sin(frame * 3.1) > 0) {
      ctx.beginPath();
      ctx.moveTo(3, -8 + j(6)); ctx.lineTo(5, 2 + j(2) * 0.3);
      ctx.stroke();
    }
    if (Math.cos(frame * 2.7) > 0.2) {
      ctx.beginPath();
      ctx.moveTo(10, 7 + j(8)); ctx.lineTo(12, -2 + j(3) * 0.3);
      ctx.stroke();
    }

    // Pointed tip terminus (not round)
    ctx.fillStyle = '#ffffee';
    ctx.beginPath();
    ctx.moveTo(22, 0); ctx.lineTo(18, -2); ctx.lineTo(18, 2);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    // Dense spark shower
    if (Math.random() < 0.6) {
      particles.spawn('spark', x, y, {
        vx: (Math.random() - 0.5) * 5, vy: (Math.random() - 0.5) * 5, size: 3.5,
      });
    }
    if (Math.random() < 0.3) {
      particles.spawn('spark', x + (Math.random() - 0.5) * 12 * size, y + (Math.random() - 0.5) * 12 * size, {
        vx: (Math.random() - 0.5) * 2, vy: (Math.random() - 0.5) * 2, size: 2,
      });
    }
    return;
  }

  // Add aura for charged attacks (level 2+)
  if (chargeLevel >= 2) {
    const auraSize = chargeLevel === 3 ? 35 : 25;
    const pulseScale = 1 + Math.sin(frame * 0.3) * 0.15;
    ctx.save();
    ctx.globalAlpha = 0.3;
    drawInkWash(ctx, x, y, auraSize * size * pulseScale, elem.glowColor, 0.5);
    ctx.restore();

    // Energy ring for max charge
    if (chargeLevel === 3) {
      ctx.strokeStyle = elem.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 20 * size, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  if (elem.id === 'fire') {
    // === FIRE: Brush stroke flames with ember particles ===

    // Outer glow wash (scaled)
    drawInkWash(ctx, x, y, 18 * size, 'rgba(204,68,34,0.3)', 0.4);

    // Brush stroke flame body (scaled)
    const flamePoints = [];
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const wobble = Math.sin(frame * 0.4 + i * 0.8) * 3 * size;
      flamePoints.push({
        x: x - dir * 12 * size + dir * t * 24 * size,
        y: y + wobble * (1 - t),
      });
    }
    drawBrushStroke(ctx, flamePoints, {
      baseWidth: 8 * size,
      color: elem.color,
      pressureStart: 0.8,
      pressureMid: 1.0,
      pressureEnd: 0.3,
      wobble: 2 * size,
    });

    // Inner bright core (scaled)
    ctx.fillStyle = '#ffaa33';
    ctx.beginPath();
    ctx.arc(x + dir * 4, y, 4 * size, 0, Math.PI * 2);
    ctx.fill();

    // Hot center (scaled)
    ctx.fillStyle = '#fff8dc';
    ctx.beginPath();
    ctx.arc(x + dir * 4, y, 2 * size, 0, Math.PI * 2);
    ctx.fill();

    // Spawn ember particles (more for charged)
    if (Math.random() < 0.3 + chargeLevel * 0.15) {
      particles.spawn('ember', x - dir * 6, y + (Math.random() - 0.5) * 8 * size, {
        vx: -dir * 1 + (Math.random() - 0.5),
        vy: -1.5 - Math.random(),
        size: 3 * size,
      });
    }

  } else if (elem.id === 'ice') {
    // === ICE: Crystalline diamond with frost trail (scaled) ===

    // Frost glow wash
    drawInkWash(ctx, x, y, 16 * size, elem.glowColor, 0.3);

    // Rotating crystal
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(frame * 0.08);
    ctx.scale(size, size);

    // Outer crystal shape
    ctx.fillStyle = elem.color;
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.lineTo(0, -6);
    ctx.lineTo(8, 0);
    ctx.lineTo(0, 6);
    ctx.closePath();
    ctx.fill();

    // Inner highlight
    ctx.fillStyle = '#aaddff';
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(0, -3);
    ctx.lineTo(4, 0);
    ctx.lineTo(0, 3);
    ctx.closePath();
    ctx.fill();

    // Center gleam
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(0, -1, 2, 0, Math.PI * 2);
    ctx.fill();

    // Ink outline
    ctx.strokeStyle = INK.inkMedium;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.lineTo(0, -6);
    ctx.lineTo(8, 0);
    ctx.lineTo(0, 6);
    ctx.closePath();
    ctx.stroke();

    ctx.restore();

    // Spawn frost particles (more for charged)
    if (Math.random() < 0.2 + chargeLevel * 0.1) {
      particles.spawn('frost', x - dir * 8, y + (Math.random() - 0.5) * 6 * size, {
        vx: -dir * 0.5,
        vy: 0.3 + Math.random() * 0.5,
        size: 3 * size,
      });
    }

  } else if (elem.id === 'lightning') {
    // === LIGHTNING: Calligraphy-style bolt (scaled) ===

    // Electric glow wash
    drawInkWash(ctx, x, y, 14 * size, elem.glowColor, 0.4);

    // Main bolt with brush stroke (scaled)
    const jitter1 = Math.sin(frame * 0.8) * 3 * size;
    const jitter2 = Math.cos(frame * 1.2) * 3 * size;

    const boltPoints = [
      { x: x - dir * 14 * size, y: y + jitter1 },
      { x: x - dir * 6 * size, y: y - 4 * size + jitter2 },
      { x: x + dir * 2 * size, y: y + 3 * size - jitter1 },
      { x: x + dir * 12 * size, y: y + jitter2 * 0.5 },
    ];

    drawBrushStroke(ctx, boltPoints, {
      baseWidth: 6 * size,
      color: elem.color,
      pressureStart: 0.9,
      pressureMid: 0.6,
      pressureEnd: 0.2,
      wobble: 1.5 * size,
    });

    // Branch bolts (scaled)
    ctx.strokeStyle = '#ffff88';
    ctx.lineWidth = 1.5 * size;
    ctx.beginPath();
    ctx.moveTo(x - dir * 4 * size, y - 2 * size);
    ctx.lineTo(x - dir * 8 * size, y - 8 * size + jitter1);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + dir * 2 * size, y + 2 * size);
    ctx.lineTo(x + dir * 6 * size, y + 7 * size - jitter2);
    ctx.stroke();

    // Tip glow (scaled)
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x + dir * 12 * size, y, 4 * size, 0, Math.PI * 2);
    ctx.fill();

    // Spawn spark particles (more for charged)
    if (Math.random() < 0.4 + chargeLevel * 0.15) {
      particles.spawn('spark', x + (Math.random() - 0.5) * 20 * size, y + (Math.random() - 0.5) * 10 * size, {
        vx: (Math.random() - 0.5) * 3,
        vy: (Math.random() - 0.5) * 3,
        size: 2 * size,
      });
    }

  } else if (elem.id === 'stone') {
    // === STONE: Textured boulder with hatching and debris (scaled) ===

    // Dust cloud wash
    drawInkWash(ctx, x, y, 16 * size, elem.glowColor, 0.35);

    // Rock body (irregular polygon - scaled)
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);

    ctx.fillStyle = elem.color;
    ctx.beginPath();
    ctx.moveTo(-7, 3);
    ctx.lineTo(-5, -6);
    ctx.lineTo(2, -5);
    ctx.lineTo(7, -1);
    ctx.lineTo(5, 5);
    ctx.lineTo(-2, 6);
    ctx.closePath();
    ctx.fill();

    // Highlight facet
    ctx.fillStyle = '#9a8054';
    ctx.beginPath();
    ctx.moveTo(-4, -4);
    ctx.lineTo(1, -4);
    ctx.lineTo(3, 0);
    ctx.lineTo(-2, 1);
    ctx.closePath();
    ctx.fill();

    // Ink hatching for texture
    ctx.strokeStyle = INK.inkMedium;
    ctx.lineWidth = 0.8;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-4 + i * 3, -3);
      ctx.lineTo(-2 + i * 3, 2);
      ctx.stroke();
    }

    // Ink outline
    ctx.strokeStyle = INK.inkDark;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-7, 3);
    ctx.lineTo(-5, -6);
    ctx.lineTo(2, -5);
    ctx.lineTo(7, -1);
    ctx.lineTo(5, 5);
    ctx.lineTo(-2, 6);
    ctx.closePath();
    ctx.stroke();

    ctx.restore();

    // Spawn debris particles (more for charged)
    if (Math.random() < 0.15 + chargeLevel * 0.1) {
      particles.spawn('debris', x - dir * 8, y + (Math.random() - 0.5) * 8 * size, {
        vx: -dir * 1.5 + (Math.random() - 0.5),
        vy: -1 + Math.random() * 2,
      });
    }
  }
};

// ============================================================
// SAVE / LOAD (localStorage)
// ============================================================
const SAVE_KEY = 'hanziSamurai_save';
const SAVE_VERSION = 3;

const defaultStats = () => ({
  gamesPlayed: 0,
  stagesCompleted: 0,
  timePlayed: 0,
  enemiesDefeated: 0,
  highestWave: 0,
  longestCombo: 0,
});

const saveGame = (stageNum, srsMap, stats, hskLevels) => {
  const data = { version: SAVE_VERSION, stageNum, srsMap, stats: stats || defaultStats(), encounteredDialogues: [], hskLevels: hskLevels || null, timestamp: Date.now() };
  // Preserve existing encounteredDialogues and hskLevels from current save
  try {
    const existing = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
    if (existing.encounteredDialogues) data.encounteredDialogues = existing.encounteredDialogues;
    if (existing.stats && !stats) data.stats = existing.stats;
    if (existing.hskLevels && !hskLevels) data.hskLevels = existing.hskLevels;
  } catch (e) {}
  // Local cache (instant)
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) {}
  // Cloud save (non-blocking)
  if (auth.currentUser) {
    saveToCloud(auth.currentUser.uid, data).catch(e => console.warn('Cloud save failed:', e));
  }
};

const loadGame = () => {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data.stageNum || !data.srsMap) return null;
    // Migrate v1 → v2
    if (!data.version || data.version < 2) {
      data.stats = defaultStats();
      data.encounteredDialogues = [];
      data.version = 2;
    }
    // Migrate v2 → v3: srsMap keys hanzi → id (supports split entries)
    if (data.version < 3) {
      const newSrs = {};
      for (const [key, card] of Object.entries(data.srsMap)) {
        const ids = HANZI_TO_IDS[key];
        if (ids && ids.length > 1) {
          // Split entry: copy progress to all new IDs (generous — user keeps credit)
          ids.forEach(id => { newSrs[id] = { ...card }; });
        } else if (ids) {
          newSrs[ids[0]] = card;
        } else {
          // Unknown key (maybe removed word) — keep as-is
          newSrs[key] = card;
        }
      }
      data.srsMap = newSrs;
      data.version = 3;
    }
    if (!data.stats) data.stats = defaultStats();
    if (!data.encounteredDialogues) data.encounteredDialogues = [];
    if (data.hskLevels && !Array.isArray(data.hskLevels)) data.hskLevels = null;
    return data;
  } catch (e) {
    return null;
  }
};

const clearSave = () => {
  localStorage.removeItem(SAVE_KEY);
  if (auth.currentUser) {
    deleteCloudSave(auth.currentUser.uid).catch(e => console.warn('Cloud delete failed:', e));
  }
};

// ============================================================
// INTRO STORY SCREEN (shown on first new game)
// ============================================================
// Each page is an array of paragraphs (strings). Empty string = blank spacer line.
// Text is revealed character-by-character with a typewriter effect.
// All paragraphs are always in the DOM (invisible until revealed) to prevent layout shifts.
function IntroStoryScreen({ pages, onDone }) {
  const [pageIdx, setPageIdx] = useState(0);
  const [phase, setPhase] = useState('fadein'); // fadein → typing → waiting → fadeout
  const [opacity, setOpacity] = useState(0);
  // totalChars = total characters revealed so far across all paragraphs on current page
  const [totalChars, setTotalChars] = useState(0);
  const skipRef = useRef(false);
  const doneRef = useRef(false);

  const lines = pages[pageIdx];
  const isLastPage = pageIdx >= pages.length - 1;

  // Compute cumulative char counts per paragraph for the current page
  // cumLen[i] = total chars in paragraphs 0..i (excluding spacers which have 0 length)
  const cumLen = [];
  let runningTotal = 0;
  for (let i = 0; i < lines.length; i++) {
    runningTotal += lines[i].length;
    cumLen.push(runningTotal);
  }
  const pageTotal = runningTotal;

  useEffect(() => {
    if (phase === 'fadein') {
      let t = 0;
      const id = setInterval(() => {
        t += 0.025;
        if (t >= 1) { setOpacity(1); setPhase('typing'); clearInterval(id); }
        else setOpacity(t);
      }, 30);
      return () => clearInterval(id);
    }
    if (phase === 'typing') {
      skipRef.current = false;
      setTotalChars(0);
      let count = 0;
      const id = setInterval(() => {
        if (skipRef.current) {
          setTotalChars(pageTotal);
          setPhase('waiting');
          clearInterval(id);
          return;
        }
        count++;
        setTotalChars(count);
        if (count >= pageTotal) {
          setPhase('waiting');
          clearInterval(id);
        }
      }, 30);
      return () => clearInterval(id);
    }
    if (phase === 'fadeout') {
      let t = 1;
      const id = setInterval(() => {
        t -= 0.03;
        if (t <= 0) {
          setOpacity(0);
          clearInterval(id);
          if (isLastPage) {
            if (!doneRef.current) { doneRef.current = true; onDone(); }
          } else {
            setTotalChars(0);
            skipRef.current = false;
            setPageIdx(p => p + 1);
            setPhase('fadein');
          }
        }
        else setOpacity(t);
      }, 30);
      return () => clearInterval(id);
    }
  }, [phase, pageTotal, isLastPage, onDone]);

  const handleTap = useCallback(() => {
    if (phase === 'fadein') return;
    if (phase === 'typing') { skipRef.current = true; return; }
    if (phase === 'waiting') setPhase('fadeout');
  }, [phase]);

  return (
    <div
      onClick={handleTap}
      style={{
        opacity,
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        padding: '24px 24px 60px',
        userSelect: 'none',
        position: 'relative',
      }}
    >
      <div style={{ maxWidth: '480px', width: '100%' }}>
        {lines.map((line, i) => {
          // How many chars have been "spent" before this paragraph
          const charsBefore = i > 0 ? cumLen[i - 1] : 0;
          const charsForThis = totalChars - charsBefore;

          if (line === '') {
            // Spacer — always present for stable layout, invisible until reached
            return <div key={`${pageIdx}-${i}`} style={{ height: '12px' }} />;
          }

          const revealed = Math.max(0, Math.min(line.length, charsForThis));
          const isTyping = revealed > 0 && revealed < line.length && phase === 'typing';
          const isQuote = line.startsWith('"') || line.startsWith('\u201C');
          const textColor = isQuote ? '#c8a050' : '#8a7a6a';

          return (
            <p
              key={`${pageIdx}-${i}`}
              style={{
                fontFamily: isQuote ? '"Cinzel", serif' : 'inherit',
                fontSize: '13px',
                lineHeight: '1.9',
                color: revealed > 0 ? textColor : 'transparent',
                fontStyle: isQuote ? 'italic' : 'normal',
                letterSpacing: '0.03em',
              }}
            >
              {/* Show revealed portion in color, rest invisible but present for layout */}
              <span>{line.slice(0, revealed)}</span>
              {isTyping && <span style={{ color: textColor, opacity: 0.5, animation: 'introBlink 1s step-end infinite' }}>|</span>}
              <span style={{ color: 'transparent' }}>{line.slice(revealed)}</span>
            </p>
          );
        })}
      </div>

      <p style={{
        position: 'absolute',
        bottom: '20px',
        fontSize: phase === 'waiting' ? '11px' : '10px',
        color: phase === 'waiting' ? '#5a4a3a' : '#3a3025',
        letterSpacing: phase === 'waiting' ? '0.15em' : '0.1em',
        animation: phase === 'waiting' ? 'introPulse 2s ease-in-out infinite' : 'none',
        opacity: (phase === 'waiting' || phase === 'typing') ? 1 : 0,
        transition: 'opacity 0.3s',
      }}>
        {phase === 'waiting' ? 'TAP TO CONTINUE' : 'TAP TO SKIP'}
      </p>

      <style>{`
        @keyframes introBlink { 0%, 50% { opacity: 0.6; } 51%, 100% { opacity: 0; } }
        @keyframes introPulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 0.8; } }
      `}</style>
    </div>
  );
}

// ============================================================
// MAIN COMPONENT
// ============================================================
export default function HanziSamurai() {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const [gameState, setGameState] = useState('menu');
  const sRef = useRef(null);
  const keysRef = useRef({});
  const [reviewData, setReviewData] = useState([]);
  const [srsMap, setSrsMap] = useState({});
  // vocabulary state removed — vocabulary screen reads directly from ALL_VOCAB + srsMap
  const [playerHP, setPlayerHP] = useState(5);
  const [stageNum, setStageNum] = useState(1);
  const [dialogueCapture, setDialogueCapture] = useState(null);
  const [scrollBanners, setScrollBanners] = useState([]);  // Array of banners for stacking
  const [chargingSkillIdx, setChargingSkillIdx] = useState(null);  // React state mirror for mobile button re-render
  const [showNewGameConfirm, setShowNewGameConfirm] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedbackText, setFeedbackText] = useState('');
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [showNews, setShowNews] = useState(false);
  const [screenShakeEnabled, setScreenShakeEnabled] = useState(true);
  const [slowMoEnabled, setSlowMoEnabled] = useState(true);
  // HSK level toggles: null = auto (linear progression), [bool,bool,bool] = custom override
  const [hskLevels, setHskLevels] = useState(null);
  const [stageSkills, setStageSkills] = useState([]);
  const [flippedCards, setFlippedCards] = useState([false, false, false, false]);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [reviewRatings, setReviewRatings] = useState({});
  const [reviewRevealed, setReviewRevealed] = useState(false);
  const [reviewIntro, setReviewIntro] = useState(true);
  const [introLines, setIntroLines] = useState(null); // null or { lines: [], skills } for story intro
  const [tutorialHint, setTutorialHint] = useState(null); // { text, timer } for in-game hints
  const tutorialShown = useRef({}); // tracks which hints were already shown this session
  const masterUsedThisGame = useRef(false); // Chinese Master: once per game (across all stages)
  const [vocabDetail, setVocabDetail] = useState(null); // null or vocab object {hanzi,pinyin,english,hsk}
  const [breakdownOpen, setBreakdownOpen] = useState(false); // character breakdown toggle in vocab modal
  const [fontReady, setFontReady] = useState(false);
  const [isEndless, setIsEndless] = useState(false);
  const [waveTransition, setWaveTransition] = useState(null);  // { wave: N } during wave transitions
  const [vocabSearch, setVocabSearch] = useState('');
  const [vocabHskFilter, setVocabHskFilter] = useState(0); // 0=All, 1/2/3=specific HSK level
  const [voiceHeld, setVoiceHeld] = useState(false);
  voiceHeldSetter = setVoiceHeld; // expose to module-level speech functions
  const [masterVolume, setMasterVolume] = useState(0.5);
  const [musicVolume, setMusicVolume] = useState(0.35); // music sub-mix (0–1)
  const [sfxVolume, setSfxVolume] = useState(1.0);      // sfx sub-mix: game sound effects (0–1)
  const [voiceVolume, setVoiceVolume] = useState(1.0);  // voice sub-mix: spoken Chinese audio/TTS (0–1)
  const [musicMuted, setMusicMuted] = useState(false);
  const [swipeAnim, setSwipeAnim] = useState(null);     // null | 'exit-left' | 'exit-right' | 'enter-left' | 'enter-right'
  const swipeHintShown = useRef(false);
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isGuest, setIsGuest] = useState(false);
  const [gameStats, setGameStats] = useState(defaultStats);
  const gameStatsRef = useRef(defaultStats());
  const playTimeRef = useRef({ lastTick: 0 }); // for tracking timePlayed
  const [encounteredDialogues, setEncounteredDialogues] = useState([]);
  const encounteredDialoguesRef = useRef(new Set());
  const [vocabTab, setVocabTab] = useState('words'); // 'words' or 'cries'
  const [vocabSort, setVocabSort] = useState('default'); // 'default' | 'alpha' | 'alpha-desc' | 'mastery' | 'mastery-desc'
  const [howToPlayStep, setHowToPlayStep] = useState(null); // null=hidden, 0+=current slide index
  const rafRef = useRef(null);
  const uiFadeRef = useRef(null); // DOM ref for UI fade overlay
  const scrollBannersRef = useRef([]);
  const dialogueTimeoutRef = useRef(null);
  const gameStateRef = useRef('menu');
  const stageDataRef = useRef(null);
  const skillsRef = useRef([]);

  // Mobile/responsive state
  const [isMobile, setIsMobile] = useState(false);
  const [isPortrait, setIsPortrait] = useState(false);
  const isMobileRef = useRef(false);
  const touchRef = useRef({ left: false, right: false, jump: false, skills: [false, false, false, false] });
  const joystickRef = useRef({ active: false, startX: 0, startY: 0, currentX: 0, currentY: 0, jumpTriggered: false });
  // Safe area insets (in canvas-space pixels) for HUD positioning
  const safeAreaRef = useRef({ top: 0, right: 0, bottom: 0, left: 0 });

  // Auth listener — loads cloud save on login (only once per session)
  const hasLoadedSave = useRef(false);
  useEffect(() => {
    const unsub = onAuthChange((firebaseUser) => {
      setUser(firebaseUser);
      setAuthLoading(false);
      if (firebaseUser && !hasLoadedSave.current) {
        hasLoadedSave.current = true;
        loadFromCloud(firebaseUser.uid).then(cloudData => {
          if (cloudData && cloudData.srsMap) {
            // Migrate cloud data v2 → v3 if needed
            if (!cloudData.version || cloudData.version < 3) {
              const newSrs = {};
              for (const [key, card] of Object.entries(cloudData.srsMap)) {
                const ids = HANZI_TO_IDS[key];
                if (ids && ids.length > 1) {
                  ids.forEach(id => { newSrs[id] = { ...card }; });
                } else if (ids) {
                  newSrs[ids[0]] = card;
                } else {
                  newSrs[key] = card;
                }
              }
              cloudData.srsMap = newSrs;
              cloudData.version = 3;
            }
            setSrsMap(cloudData.srsMap);
            setStageNum(cloudData.stageNum || 1);
            if (cloudData.stats) setGameStats(cloudData.stats);
            if (cloudData.encounteredDialogues) setEncounteredDialogues(cloudData.encounteredDialogues);
            if (cloudData.hskLevels) setHskLevels(cloudData.hskLevels);
            // Also cache locally
            try { localStorage.setItem(SAVE_KEY, JSON.stringify(cloudData)); } catch (e) {}
          } else {
            // No cloud save — check localStorage fallback
            const local = loadGame();
            if (local) {
              setSrsMap(local.srsMap);
              setStageNum(local.stageNum);
              if (local.stats) setGameStats(local.stats);
              if (local.encounteredDialogues) setEncounteredDialogues(local.encounteredDialogues);
              if (local.hskLevels) setHskLevels(local.hskLevels);
            }
          }
        }).catch(() => {
          // Cloud load failed — fall back to local
          const local = loadGame();
          if (local) {
            setSrsMap(local.srsMap);
            setStageNum(local.stageNum);
            if (local.stats) setGameStats(local.stats);
            if (local.encounteredDialogues) setEncounteredDialogues(local.encounteredDialogues);
            if (local.hskLevels) setHskLevels(local.hskLevels);
          }
        });
      } else if (!firebaseUser) {
        hasLoadedSave.current = false; // Reset on sign-out so next login loads again
      }
    });
    return unsub;
  }, []);

  useEffect(() => { scrollBannersRef.current = scrollBanners; }, [scrollBanners]);
  useEffect(() => { gameStateRef.current = gameState; }, [gameState]);
  useEffect(() => { skillsRef.current = stageSkills; }, [stageSkills]);
  useEffect(() => { gameStatsRef.current = gameStats; }, [gameStats]);
  useEffect(() => { encounteredDialoguesRef.current = new Set(encounteredDialogues.map(d => d.hanzi)); }, [encounteredDialogues]);

  // Reset flip cards when entering skill select
  useEffect(() => { if (gameState === 'skillSelect') setFlippedCards([false, false, false, false]); }, [gameState]);
  // Auto-fullscreen on every game state change (aggressive)
  useEffect(() => { tryFullscreen(); }, [gameState]);

  // Screen wake lock — prevent screen sleep during gameplay
  useEffect(() => {
    if (gameState !== 'playing') return;
    let wakeLock = null;
    const request = async () => {
      try {
        if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen');
      } catch (_) { /* unsupported or permission denied */ }
    };
    request();
    const onVis = () => { if (document.visibilityState === 'visible') request(); };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      wakeLock?.release().catch(() => {});
    };
  }, [gameState]);

  // Android back button — navigate to menu instead of closing the TWA
  useEffect(() => {
    if (gameState === 'menu') return;
    window.history.pushState({ screen: gameState }, '');
    const onPopState = () => {
      if (gameStateRef.current !== 'menu') setGameState('menu');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [gameState]);

  // Music engine — crossfade on game state or theme change
  const currentThemeRef = useRef(0);
  useEffect(() => {
    const themeIdx = sRef.current ? (sRef.current.themeIdx || 0) : 0;
    currentThemeRef.current = themeIdx;
    musicEngine.crossfadeTo(gameState, themeIdx);
  }, [gameState, stageNum]);

  // AudioContext requires a user gesture to start on modern browsers.
  // This one-time listener catches the very first click/touch anywhere on the page,
  // initialises the engine (creating or resuming the AudioContext within the gesture
  // call-stack), then forces playback for whatever game state is active.
  useEffect(() => {
    const unlockAudio = async () => {
      document.removeEventListener('click', unlockAudio, true);
      document.removeEventListener('touchstart', unlockAudio, true);
      // 1. Initialise engine if needed (creates AudioContext + starts _loadAllMp3s)
      if (!musicEngine.initialized) musicEngine.init();
      // 2. Resume suspended AudioContext (must be inside user gesture)
      const ctx = getAudioCtx();
      if (ctx && ctx.state === 'suspended') {
        try { await ctx.resume(); } catch (_) {}
      }
      // 3. If buffers are already loaded, play immediately
      const hasBuffers = Object.keys(musicEngine._mp3Buffers).length > 0;
      if (hasBuffers) {
        musicEngine.play(gameStateRef.current, currentThemeRef.current);
      } else {
        // 4. Buffers not ready yet — set playing state so _loadAllMp3s retry
        //    logic will pick it up when loading finishes. Also poll briefly.
        musicEngine.currentState = gameStateRef.current;
        musicEngine.currentTheme = currentThemeRef.current;
        musicEngine.playing = true;
        // Poll for up to 5 seconds in case decodeAudioData is still running
        let attempts = 0;
        const poll = setInterval(() => {
          attempts++;
          if (Object.keys(musicEngine._mp3Buffers).length > 0 && !musicEngine._mp3Source) {
            musicEngine.play(gameStateRef.current, currentThemeRef.current);
            clearInterval(poll);
          } else if (attempts >= 50) {
            clearInterval(poll);
          }
        }, 100);
      }
    };
    document.addEventListener('click', unlockAudio, true);
    document.addEventListener('touchstart', unlockAudio, true);
    return () => {
      document.removeEventListener('click', unlockAudio, true);
      document.removeEventListener('touchstart', unlockAudio, true);
    };
  }, []);

  // Sync volume
  useEffect(() => { musicEngine.setVolume(masterVolume); }, [masterVolume]);
  useEffect(() => { musicEngine.setMusicVolume(musicVolume); }, [musicVolume]);
  useEffect(() => { musicEngine.setSfxVolume(sfxVolume); }, [sfxVolume]);
  useEffect(() => { _speechVolScale = voiceVolume; }, [voiceVolume]);
  useEffect(() => { musicEngine.setMuted(musicMuted); }, [musicMuted]);

  // Cleanup music on unmount
  useEffect(() => () => { musicEngine.stop(); }, []);

  // Detect when Ma Shan Zheng font is loaded to prevent flash of unstyled text
  useEffect(() => {
    let cancelled = false;
    const done = () => { if (!cancelled) setFontReady(true); };
    // Try explicit load first (most reliable)
    if (document.fonts && document.fonts.load) {
      document.fonts.load('1em "Ma Shan Zheng"').then(done).catch(done);
    }
    // Also listen for all fonts ready
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(done);
    }
    // Hard fallback — always show after 600ms regardless
    const timer = setTimeout(done, 600);
    return () => { cancelled = true; clearTimeout(timer); };
  }, []);

  // Sync settings to module-level objects
  useEffect(() => { screenShake.enabled = screenShakeEnabled; }, [screenShakeEnabled]);
  useEffect(() => { _slowMoEnabled = slowMoEnabled; }, [slowMoEnabled]);

  // ============================================================
  // MOBILE DETECTION & RESPONSIVE SIZING
  // ============================================================
  useEffect(() => {
    const checkMobile = () => {
      const mobile = 'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 768;
      setIsMobile(mobile);
      isMobileRef.current = mobile;
    };
    const recalcDimensions = () => {
      checkMobile();
      const ar = Math.max(window.innerWidth, window.innerHeight) / Math.min(window.innerWidth, window.innerHeight);
      W = isMobileRef.current ? Math.round(H * ar) : BASE_W;
      setIsPortrait(window.innerHeight > window.innerWidth);
      // Read CSS safe area insets and convert to canvas-space pixels
      if (isMobileRef.current) {
        const cs = getComputedStyle(document.documentElement);
        const cssW = window.innerWidth;
        const cssH = window.innerHeight;
        const scaleX = W / cssW;
        const scaleY = H / cssH;
        const pxVal = (v) => parseFloat(v) || 0;
        safeAreaRef.current = {
          top: pxVal(cs.getPropertyValue('--sai-top')) * scaleY,
          right: pxVal(cs.getPropertyValue('--sai-right')) * scaleX,
          bottom: pxVal(cs.getPropertyValue('--sai-bottom')) * scaleY,
          left: pxVal(cs.getPropertyValue('--sai-left')) * scaleX,
        };
      } else {
        safeAreaRef.current = { top: 0, right: 0, bottom: 0, left: 0 };
      }
    };
    recalcDimensions();
    window.addEventListener('resize', recalcDimensions);
    document.addEventListener('fullscreenchange', recalcDimensions);
    document.addEventListener('webkitfullscreenchange', recalcDimensions);
    return () => {
      window.removeEventListener('resize', recalcDimensions);
      document.removeEventListener('fullscreenchange', recalcDimensions);
      document.removeEventListener('webkitfullscreenchange', recalcDimensions);
    };
  }, []);

  // Touch control handlers for mobile
  const handleTouchStart = useCallback((action) => {
    if (!musicEngine.initialized) musicEngine.init();
    const s = sRef.current;
    if (!s || s.stageComplete) return;

    if (action === 'left') touchRef.current.left = true;
    if (action === 'right') touchRef.current.right = true;
    if (action === 'jump' && !s.masterEncounter) {
      touchRef.current.jump = true;
      // Trigger jump logic
      if (s.grounded) {
        s.pvy = -11;
        s.grounded = false;
        playSound('jump');
      } else if (s.canDoubleJump) {
        s.pvy = -9;
        s.canDoubleJump = false;
        s.isDoubleJumping = true;
        playSound('jump');
        for (let i = 0; i < 6; i++) {
          particles.spawn('dust', s.px + s.pw / 2, s.py + s.ph, {
            vx: (Math.random() - 0.5) * 3,
            vy: Math.random() * 2,
          });
        }
      }
    }
    if (action.startsWith('skill')) {
      const idx = parseInt(action.replace('skill', ''));
      // During master encounter: skill press = answer, not projectile
      if (s.masterEncounter && s.masterEncounter.phase === 'testing') {
        s.masterSkillPressed = idx;
        return;
      }
      if (s.skills[idx] && s.skills[idx].cooldown <= 0 && s.chargingSkill === null) {
        // Start charging — projectile fires on touch end
        s.chargingSkill = idx;
        s.chargeStart = Date.now();
        s.chargeLevel = 0;
        setChargingSkillIdx(idx);
      }
    }
  }, []);

  const handleTouchEnd = useCallback((action) => {
    if (action === 'left') touchRef.current.left = false;
    if (action === 'right') touchRef.current.right = false;
    if (action === 'jump') touchRef.current.jump = false;
    // Release charged skill on touch end
    if (action.startsWith('skill')) {
      const s = sRef.current;
      if (!s) return;
      // During master encounter: don't fire projectile
      if (s.masterEncounter) return;
      const idx = parseInt(action.replace('skill', ''));
      if (s.chargingSkill === idx && s.skills[idx]) {
        const skill = s.skills[idx];
        const chargeTime = Date.now() - s.chargeStart;
        let chargeLevel = 1, size = 1, damage = 2, speed = 8;
        if (chargeTime > 600) { chargeLevel = 3; size = 2.0; damage = 6; speed = 10; }
        else if (chargeTime > 200) { chargeLevel = 2; size = 1.4; damage = 4; speed = 9; }
        const newProjs = spawnElementSkill(s, skill, idx, chargeLevel, size, damage, speed, _handleEnemyKillRef);
        newProjs.forEach(p => s.skillProjectiles.push(p));
        const baseCd = s.skills[idx].baseCooldown || SKILL_COOLDOWN;
        s.skills[idx].cooldown = baseCd + (chargeLevel - 1) * 10;
        playSound(`skill_${skill.element.id}`);
        s.chargingSkill = null;
        s.chargeStart = 0;
        s.attackTimer = 15;
        setChargingSkillIdx(null);
      }
    }
  }, []);

  // ============================================================
  // INIT STATE
  // ============================================================
  const initState = useCallback((skills, waveNum) => {
    const effectiveStage = isEndless ? (waveNum || 1) + 2 : stageNum; // Endless starts at difficulty ~3
    const stage = generateStage(effectiveStage);
    stageDataRef.current = stage;

    // In endless mode: no scrolls, pure combat review
    let scrolls = [];
    if (!isEndless) {
      const stageHanzi = selectStageHanzi(ALL_VOCAB, srsMap, stageNum, stage.scrollsPerStage, hskLevels);
      preloadStageAudio(stageHanzi);
      const scrollCount = Math.min(stage.scrollPositions.length, stageHanzi.length);
      scrolls = stage.scrollPositions.slice(0, scrollCount).map((pos, i) => {
        const vocab = stageHanzi[i];
        return {
          x: pos.x, y: pos.py,
          id: vocab.id, hanzi: vocab.hanzi, pinyin: vocab.pinyin, english: vocab.english,
          collected: false, isReview: false,
        };
      });
    }

    // Assign shields: endless = always, normal = stage > 1
    stage.enemies.forEach(e => {
      if (isEndless || stageNum > 1) {
        const skillIdx = Math.floor(Math.random() * 4);
        e.shieldSkillIdx = skillIdx;
        e.shieldVocab = skills[skillIdx].vocab;
        e.shieldElement = skills[skillIdx].element;
        e.shieldActive = true;
        e.shieldCooldown = 0;
      } else {
        e.shieldActive = false;
      }
    });

    // Assign skills to environmental hazards
    if (stage.hazards) {
      stage.hazards.forEach(h => {
        const skillIdx = Math.floor(Math.random() * 4);
        h.skillIdx = skillIdx;
        h.vocab = skills[skillIdx].vocab;
        h.element = skills[skillIdx].element;
      });
    }

    // Calculate mastery-based cooldowns for each skill
    const skillsWithMastery = skills.map(sk => {
      const card = srsMap[sk.vocab.id];
      const reps = card?.repetitions || 0;
      const masteryStars = Math.min(5, Math.floor(reps / 2) + (card?.easeFactor > 2.5 ? 1 : 0));
      const baseCooldown = 90;
      const masteryBonus = Math.min(50, reps * 10);
      return {
        ...sk,
        cooldown: 0,
        masteryStars,
        baseCooldown: baseCooldown - masteryBonus,
      };
    });

    sRef.current = {
      px: 60, py: getGroundY(60, stage.heightmap) - 44, pvx: 0, pvy: 0, pw: 28, ph: 44,
      facing: 1, grounded: false,
      canDoubleJump: true,
      camX: 0, hp: 5, maxHP: 5, iframes: 0,
      scrolls, enemies: stage.enemies, hazards: stage.hazards || [], skillProjectiles: [],
      collected: [], passed: new Set(), frame: 0, stageComplete: false, pendingVocab: [],
      stageW: stage.stageW,
      heightmap: stage.heightmap,
      skills: skillsWithMastery,
      chargingSkill: null, chargeStart: 0, chargeLevel: 0,
      combo: 0, maxCombo: 0, comboTimer: 0,
      wrongPenaltyCooldown: 0,
      voiceFeedback: null,
      // Animation
      animState: 'idle', animFrame: 0, attackTimer: 0,
      // Enemy projectiles
      enemyProjectiles: [],
      // Endless mode tracking
      isEndless,
      endlessWave: waveNum || 1,
      enemiesKilled: 0,
      totalEnemyCount: stage.enemies.length, // original spawn count (doesn't shrink as enemies die)
      isLongStage: stage.isLongStage || false,
      isDoubleJumping: false,
      // Chinese Master encounter
      masterEncounter: null, masterEncounterTriggered: false, masterSkillPressed: null,
      // Theme index for music
      themeIdx: stage.themeIdx,
      // Slow-motion & cinematic systems
      slowMo: 1.0, slowMoTimer: 0, _slowAccum: 0,
      // Death sequence
      deathSequence: false, deathFrame: 0,
      // Victory sequence
      victoryTimer: -1,
    };
    setPlayerHP(5);
    setScrollBanners([]);
    setDialogueCapture(null);
    camera.reset();
    // Track stats: increment games played
    setGameStats(prev => ({ ...prev, gamesPlayed: (prev.gamesPlayed || 0) + 1 }));
    playTimeRef.current.lastTick = Date.now();
    // Start from black and fade in for smooth transition
    screenFade.alpha = 1;
    screenFade.targetAlpha = 0;
    screenFade.speed = 0.04;
    screenFade.color = '#000';
    screenFade.callback = null;
    // Tutorial hints for early stages
    setTutorialHint(null); // clear any lingering hint
    if (stageNum === 1 && !tutorialShown.current.controls) {
      tutorialShown.current.controls = true;
      const hint = isMobile
        ? 'Swipe left/right to move \u2022 Swipe up to jump \u2022 Collect scrolls to learn new words'
        : 'Arrow keys to move \u2022 Space to jump \u2022 Collect scrolls to learn new words';
      setTimeout(() => setTutorialHint(hint), 2000);
      setTimeout(() => setTutorialHint(null), 9000);
    }
    if (stageNum === 2 && !tutorialShown.current.shields) {
      tutorialShown.current.shields = true;
      const hint = isMobile
        ? 'Enemies have shields! Tap the matching skill, or hold 🎤 and say the word in Chinese to shatter it'
        : 'Enemies have shields! Press the matching skill, or hold 🎤 and say the word in Chinese to shatter it';
      setTimeout(() => setTutorialHint(hint), 2500);
      setTimeout(() => setTutorialHint(null), 10000);
    }
    if (stageNum === 3 && !tutorialShown.current.battleCries) {
      tutorialShown.current.battleCries = true;
      setTimeout(() => setTutorialHint('Enemies shout phrases in battle! Read what they say, then defeat them — their last phrase is saved to your collection.'), 3000);
      setTimeout(() => setTutorialHint(null), 10000);
    }
  }, [stageNum, srsMap, isEndless, hskLevels]);

  // ============================================================
  // KEYBOARD INPUT
  // ============================================================
  useEffect(() => {
    const kd = (e) => {
      if (!musicEngine.initialized) musicEngine.init();
      keysRef.current[e.code] = true;
      const s = sRef.current;
      if (!s || s.stageComplete) return;

      // Skill charging START (keys 1-4)
      if (['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code)) {
        const idx = parseInt(e.code.replace('Digit', '')) - 1;
        // During master encounter: skill key = answer
        if (s.masterEncounter && s.masterEncounter.phase === 'testing') {
          s.masterSkillPressed = idx;
          return;
        }
        if (s.skills[idx] && s.skills[idx].cooldown <= 0 && s.chargingSkill === null) {
          s.chargingSkill = idx;
          s.chargeStart = Date.now();
          s.chargeLevel = 0;
          setChargingSkillIdx(idx);
        }
      }

      // Voice push-to-talk (V key) — hold to speak
      if (e.code === 'KeyV' && !e.repeat) {
        startVoiceRecognition();
        playSound('scroll_collect');
      }
    };
    const ku = (e) => {
      keysRef.current[e.code] = false;
      // Voice push-to-talk release
      if (e.code === 'KeyV') {
        stopVoiceRecognition();
      }
      const s = sRef.current;

      // Skill RELEASE - fire the charged projectile (skip during master encounter)
      if (['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code) && s && !s.stageComplete && !s.masterEncounter) {
        const idx = parseInt(e.code.replace('Digit', '')) - 1;
        if (s.chargingSkill === idx && s.skills[idx]) {
          const skill = s.skills[idx];
          const chargeTime = Date.now() - s.chargeStart;

          // Charge levels: 0-200ms = level 1, 200-600ms = level 2, 600ms+ = level 3
          let chargeLevel = 1;
          let size = 1;
          let damage = 2;
          let speed = 8;

          if (chargeTime > 600) {
            chargeLevel = 3;
            size = 2.0;
            damage = 6;
            speed = 10;
          } else if (chargeTime > 200) {
            chargeLevel = 2;
            size = 1.4;
            damage = 4;
            speed = 9;
          }

          const newProjs = spawnElementSkill(s, skill, idx, chargeLevel, size, damage, speed, _handleEnemyKillRef);
          newProjs.forEach(p => s.skillProjectiles.push(p));
          // Mastery-based cooldown: mastered skills recover faster
          const baseCd = s.skills[idx].baseCooldown || SKILL_COOLDOWN;
          s.skills[idx].cooldown = baseCd + (chargeLevel - 1) * 10;  // Higher charge = longer cooldown
          playSound(`skill_${skill.element.id}`);
          s.chargingSkill = null;
          s.chargeStart = 0;
          s.attackTimer = 15;
          setChargingSkillIdx(null);
        }
      }
    };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    return () => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); };
  }, []);

  // ============================================================
  // ENEMY KILL HANDLER
  // ============================================================
  const handleEnemyKill = (e) => {
    if (sRef.current) sRef.current.enemiesKilled = (sRef.current.enemiesKilled || 0) + 1;
    const s = sRef.current;

    // Camera zoom + slow-mo on kill
    const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
    // Bigger zoom if this might be the last enemy (stage clear)
    const remainingAlive = s ? s.enemies.filter(en => en !== e && en.hp > 0 && !en.dying).length : 1;
    if (remainingAlive === 0) {
      camera.focusOn(cx, cy, 1.15, 60, 0.06);
      if (s && _slowMoEnabled) { s.slowMo = 0.3; s.slowMoTimer = 30; }
    } else {
      camera.focusOn(cx, cy, 1.08, 20, 0.08);
      if (s && _slowMoEnabled) { s.slowMo = 0.5; s.slowMoTimer = 15; }
    }

    if (e.dlg && e.type !== 5 && !(s && s.masterEncounter)) {
      // Persist encountered dialogue for Battle Cries collection
      // Check newness BEFORE updating the collection so the popup label is accurate
      setEncounteredDialogues(prev => {
        const alreadyKnown = prev.some(d => d.hanzi === e.dlg.hanzi);
        setDialogueCapture({
          hanzi: e.dlg.hanzi, pinyin: e.dlg.pinyin, english: e.dlg.english,
          key: Date.now(), isNew: !alreadyKnown,
        });
        if (alreadyKnown) return prev;
        const next = [...prev, { hanzi: e.dlg.hanzi, pinyin: e.dlg.pinyin, english: e.dlg.english }];
        // Update localStorage so saveGame preserves it
        try {
          const raw = localStorage.getItem(SAVE_KEY);
          if (raw) {
            const save = JSON.parse(raw);
            save.encounteredDialogues = next;
            localStorage.setItem(SAVE_KEY, JSON.stringify(save));
          }
        } catch (_) {}
        return next;
      });
    }
  };
  _handleEnemyKillRef = handleEnemyKill;

  // ============================================================
  // APPLY ELEMENTAL STATUS EFFECT
  // ============================================================
  const applyStatusEffect = (e, elementId) => {
    switch (elementId) {
      case 'fire':
        e.burning = STATUS_EFFECTS.burning.duration;
        e.burnTick = STATUS_EFFECTS.burning.tickInterval;
        break;
      case 'ice':
        e.frozen = STATUS_EFFECTS.frozen.duration;
        break;
      case 'lightning':
        e.electrified = STATUS_EFFECTS.electrified.duration;
        e.ticTick = STATUS_EFFECTS.electrified.ticInterval;
        e.ticOffset = { x: 0, y: 0 };  // For random twitches
        break;
      case 'stone':
        e.stunned = STATUS_EFFECTS.stunned.duration;
        break;
    }
  };

  // ============================================================
  // GAME LOOP
  // ============================================================
  useEffect(() => {
    if (gameState !== 'playing') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const ctx = canvas.getContext('2d');
    // Initial DPI setup
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    let _prevW = W;
    if (!stageDataRef.current) return;

    const loop = () => {
      const s = sRef.current;
      if (!s || gameStateRef.current !== 'playing') { rafRef.current = requestAnimationFrame(loop); return; }
      // Read stage from ref each frame so endless wave transitions pick up new stages
      const stage = stageDataRef.current;
      if (!stage) { rafRef.current = requestAnimationFrame(loop); return; }
      // Re-sync canvas if W changed (fullscreen toggle / resize)
      if (W !== _prevW) {
        canvas.width = W * dpr;
        canvas.height = H * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        _prevW = W;
      }

      // === SLOW-MO + HITSTOP ===
      // Slow-mo timer ramp-back
      if (s.slowMoTimer > 0) {
        s.slowMoTimer--;
        if (s.slowMoTimer <= 0) s.slowMo = 1.0;
      } else if (s.slowMo < 0.99) {
        s.slowMo += (1.0 - s.slowMo) * 0.05;
        if (s.slowMo > 0.99) s.slowMo = 1.0;
      }

      // Slow-mo accumulator — skip logic frames when slowed
      s._slowAccum = (s._slowAccum || 0) + (s.slowMo || 1);
      const shouldUpdateLogic = s._slowAccum >= 1;
      if (shouldUpdateLogic) s._slowAccum -= 1;

      // Hitstop: freeze game logic but still render
      const inHitstop = hitstop.update();
      if (!inHitstop && shouldUpdateLogic) {
        s.frame++;
      }

      // Death sequence frame always advances (real-time, not slowed)
      if (s.deathSequence) s.deathFrame++;

      // Update player position ref for shield rendering (faces player)
      _playerPosRef = { x: s.px + s.pw / 2, y: s.py + s.ph / 2 };

      const k = keysRef.current;
      const touch = touchRef.current;

      if (!s.stageComplete && !inHitstop) {
        // Freeze player during Chinese Master encounter
        if (s.masterEncounter) {
          s.pvx = 0;
        } else {
        // Movement (keyboard + touch)
        const left = k.ArrowLeft || k.KeyA || touch.left;
        const right = k.ArrowRight || k.KeyD || touch.right;
        if (left) { s.pvx = -3.2; s.facing = -1; }
        else if (right) { s.pvx = 3.2; s.facing = 1; }
        else s.pvx = 0;

        // === DOUBLE JUMP MECHANIC ===
        const jumpK = k.ArrowUp || k.KeyW;
        const jumpPressed = jumpK && !s.jumpHeld;  // Only trigger on key press, not hold
        s.jumpHeld = jumpK;

        if (jumpPressed) {
          if (s.grounded) {
            // First jump from ground
            s.pvy = -10;
            s.grounded = false;
            s.canDoubleJump = true;  // Enable double jump after first jump
            playSound('jump');
          } else if (s.canDoubleJump) {
            // Double jump in mid-air
            s.pvy = -9;  // Slightly weaker than first jump
            s.canDoubleJump = false;
            s.isDoubleJumping = true;
            playSound('jump');
            // Visual feedback: small puff particles
            for (let i = 0; i < 6; i++) {
              particles.spawn('dust', s.px + s.pw / 2, s.py + s.ph, {
                vx: (Math.random() - 0.5) * 3,
                vy: Math.random() * 2,
              });
            }
          }
        }
        } // end else (not masterEncounter) — movement freeze

        // Update moving platforms
        for (const p of stage.platforms) {
          if (p.moving) {
            p.x = p.originX + Math.sin(s.frame * p.moveSpeed + p.movePhase) * p.amplitude;
          }
          // Crumble platform timer
          if (p.crumble && p.crumbleTimer >= 0) {
            p.crumbleTimer++;
            p.shakeOffset = p.crumbleTimer < 45 ? (Math.random() - 0.5) * 3 : 0;
            if (p.crumbleTimer > 50) {
              p.fallen = true;  // Mark as fallen — skip in collision & draw
              p.y = 9999;
            }
          }
        }

        const wasGrounded = s.grounded;
        const wasOnPlatform = s.onPlatform;
        const prevFeetY = s.py + s.ph;  // Player feet BEFORE movement
        s.pvy += 0.5; s.px += s.pvx; s.py += s.pvy; s.grounded = false; s.onPlatform = false;

        // If player was walking on terrain (not platform, not jumping), snap to terrain surface
        if (wasGrounded && !wasOnPlatform && s.pvy >= 0 && s.pvy <= 1.5) {
          const walkGroundY = getGroundY(s.px + s.pw / 2, s.heightmap);
          s.py = walkGroundY - s.ph; s.pvy = 0; s.grounded = true; s.canDoubleJump = true; s.isDoubleJumping = false;
        }

        for (const p of stage.platforms) {
          if (p.fallen || p.type === 'ground') continue; // Skip legacy ground platform — terrain uses heightmap
          // Horizontal overlap check (shared by all platform types)
          if (s.px + s.pw <= p.x || s.px >= p.x + p.w) continue;
          const feetY = s.py + s.ph;
          // All platforms: land from above only (player can jump through from below)
          if (s.pvy >= 0 && prevFeetY <= p.y + 6 && feetY >= p.y) {
            s.py = p.y - s.ph; s.pvy = 0; s.grounded = true; s.onPlatform = true;
            s.canDoubleJump = true; s.isDoubleJumping = false;
            // Trigger crumble on landing
            if (p.crumble && p.crumbleTimer < 0) p.crumbleTimer = 0;
          }
        }
        // Moving platform carry — apply AFTER collision resolution
        if (s.grounded) {
          for (const p of stage.platforms) {
            if (!p.moving || p.fallen) continue;
            if (s.px + s.pw > p.x && s.px < p.x + p.w && Math.abs((s.py + s.ph) - p.y) < 3) {
              const prevX = p.originX + Math.sin((s.frame - 1) * p.moveSpeed + p.movePhase) * p.amplitude;
              const currX = p.originX + Math.sin(s.frame * p.moveSpeed + p.movePhase) * p.amplitude;
              s.px += currX - prevX;
            }
          }
        }
        // Ground collision for falling player (landing from jump/air)
        const _playerGroundY = getGroundY(s.px + s.pw / 2, s.heightmap);
        if (!s.onPlatform && !s.grounded && s.py + s.ph >= _playerGroundY && s.pvy >= 0) {
          s.py = _playerGroundY - s.ph; s.pvy = 0; s.grounded = true; s.canDoubleJump = true; s.isDoubleJumping = false;
        }
        if (s.px < 0) s.px = 0;
        if (s.px > s.stageW - s.pw) s.px = s.stageW - s.pw;
        if (s.py > H + 50) { s.px = 60; s.py = getGroundY(60, s.heightmap) - s.ph; s.pvy = 0; s.hp--; setPlayerHP(s.hp); playSound('damage'); }

        if (s.iframes > 0) s.iframes--;
        if (s.attackTimer > 0) s.attackTimer--;

        // Animation state machine
        let newAnim = 'idle';
        if (s.masterEncounter && s.masterEncounter.phase === 'drinking') newAnim = 'drinking';
        else if (s.iframes > 0 && s.iframes > 45) newAnim = 'hurt';
        else if (s.attackTimer > 0) newAnim = 'attack';
        else if (!s.grounded && s.pvy < -1) {
          if (s.isDoubleJumping) newAnim = 'double_jump';
          else if (s.pvx * s.facing < -1) newAnim = 'jump_backward';
          else if (Math.abs(s.pvx) > 1) newAnim = 'jump_forward';
          else newAnim = 'jump';
        }
        else if (!s.grounded && s.pvy > 1) newAnim = 'fall';
        else if (Math.abs(s.pvx) > 0.5 && s.grounded) newAnim = 'run';
        if (newAnim !== s.animState) { s.animState = newAnim; s.animFrame = 0; }
        s.animFrame++;

        // Skill cooldowns
        s.skills.forEach(sk => { if (sk.cooldown > 0) sk.cooldown--; });

        // Wrong skill penalty cooldown
        if (s.wrongPenaltyCooldown > 0) s.wrongPenaltyCooldown--;

        // === CHINESE MASTER ENCOUNTER — trigger check ===
        // Appears every time HP drops to threshold, but only once per game
        if (!masterUsedThisGame.current && !s.masterEncounter && !s.stageComplete && !s.deathSequence
            && s.hp > 0 && s.hp <= MASTER_ENCOUNTER.HP_THRESHOLD && s.iframes === 0) {
          const aliveEnemies = s.enemies.filter(e => e.hp > 0 && !e.dying);
          masterUsedThisGame.current = true; // once per game
          s.masterEncounterTriggered = true;  // also mark on state to prevent re-entry this frame
          // Clear all HUD notifications so they don't overlap the master
          setScrollBanners([]);
          setDialogueCapture(null);
          if (dialogueTimeoutRef.current) { clearTimeout(dialogueTimeoutRef.current); dialogueTimeoutRef.current = null; }
          // Find enemies currently on screen
          const screenL = s.camX, screenR = s.camX + W;
          const vanished = aliveEnemies.filter(e => e.x + e.w > screenL && e.x < screenR).map(e => e.id);
          // Epic dramatic entrance — slow everything down hard
          const masterTgtY = Math.max(100, s.py - 130);  // clamp so hanzi scroll (drawn 80px above) stays on-screen
          const camFocusY = (s.py + masterTgtY) / 2;     // center camera between player and master
          camera.focusOn(s.px + s.pw / 2, camFocusY, 1.2, 9999, 0.015);
          s.slowMo = 0.15; s.slowMoTimer = 120;
          screenShake.add(10, 30);
          // Play mystical master encounter music
          musicEngine.playTrack('master');
          // Pick a shock line — first encounter of this session uses the special first line
          const shockLines = MASTER_ENCOUNTER.SHOCK_LINES;
          const shockLine = !s._masterSeenBefore
            ? shockLines[0]
            : shockLines[1 + Math.floor(Math.random() * (shockLines.length - 1))];
          s._masterSeenBefore = true;
          s.masterEncounter = {
            phase: 'descending', timer: 0,
            currentHanziIdx: -1, hanziTimer: 0, results: [],
            vanishedEnemyIds: vanished,
            masterX: s.px + s.pw / 2,
            masterY: -150,               // starts further above screen
            masterTargetY: masterTgtY,   // descends to godlike position above player
            shockLine,
            success: null,
            playerShockDone: false,
            masterSpeechDone: false,
          };
        }

        // === CHINESE MASTER ENCOUNTER — phase processing ===
        if (s.masterEncounter) {
          const me = s.masterEncounter;
          me.timer++;
          s.pvx = 0; s.pvy = 0; // absolute freeze

          if (me.phase === 'descending') {
            // Slow, majestic descent — lerp factor 0.025 (half the old speed)
            me.masterY += (me.masterTargetY - me.masterY) * 0.025;
            // Player shock reaction at designated frame
            if (!me.playerShockDone && me.timer === MASTER_ENCOUNTER.PLAYER_SHOCK_FRAME) {
              me.playerShockDone = true;
              playSound('damage'); // startled sound
              screenShake.add(3, 8);
            }
            // Play master entrance sound once mostly visible
            if (!me.masterSpeechDone && me.timer === MASTER_ENCOUNTER.MASTER_SPEECH_FRAME) {
              me.masterSpeechDone = true;
              playSound('victory');
            }
            if (me.timer >= MASTER_ENCOUNTER.DESCENT_FRAMES) {
              me.phase = 'testing'; me.timer = 0;
              me.currentHanziIdx = 0;
              me.hanziTimer = MASTER_ENCOUNTER.HANZI_TIMER;
            }
          } else if (me.phase === 'testing') {
            me.hanziTimer--;

            // Check skill button press — user sees hanzi, picks the skill whose pronunciation matches
            if (s.masterSkillPressed != null) {
              const pressed = s.masterSkillPressed;
              s.masterSkillPressed = null;
              if (pressed === me.currentHanziIdx) {
                // Correct!
                me.results.push(true);
                playSound('shield_break');
                for (let i = 0; i < 12; i++) {
                  particles.spawn('spark', me.masterX, me.masterY + 20, {
                    vx: (Math.random() - 0.5) * 6, vy: (Math.random() - 0.5) * 6,
                    color: '#FFD700', life: 40, size: 3,
                  });
                }
                me.currentHanziIdx++;
                if (me.currentHanziIdx >= 4) {
                  me.phase = 'result_success'; me.timer = 0; me.success = true;
                  playSound('victory'); screenShake.add(8, 12);
                } else {
                  me.hanziTimer = MASTER_ENCOUNTER.HANZI_TIMER;
                }
              } else {
                // Wrong button → fail
                me.results.push(false);
                me.phase = 'result_fail'; me.timer = 0; me.success = false;
                playSound('damage');
              }
            }

            // Check voice input — user pronounces the displayed hanzi
            if (me.phase === 'testing' && lastRecognizedWord) {
              const spoken = lastRecognizedWord;
              const alts = [...(lastRecognizedAlternatives || [])];
              lastRecognizedWord = null; lastRecognizedAlternatives = [];
              const target = s.skills[me.currentHanziIdx]?.vocab?.hanzi;
              const targetPinyin = s.skills[me.currentHanziIdx]?.vocab?.pinyin;
              // Lenient matching: accept hanzi match, pinyin match, or fuzzy voice match
              const isMatch = target && (
                spoken === target ||
                alts.includes(target) ||
                (targetPinyin && spoken.toLowerCase() === targetPinyin.toLowerCase().replace(/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/g, c => 'aeiou'['āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ'.indexOf(c) >> 2])) ||
                (typeof matchesVoiceInput === 'function' && matchesVoiceInput([spoken, ...alts], target))
              );
              if (isMatch) {
                me.results.push(true);
                playSound('shield_break');
                for (let i = 0; i < 12; i++) {
                  particles.spawn('spark', me.masterX, me.masterY + 20, {
                    vx: (Math.random() - 0.5) * 6, vy: (Math.random() - 0.5) * 6,
                    color: '#FFD700', life: 40, size: 3,
                  });
                }
                me.currentHanziIdx++;
                if (me.currentHanziIdx >= 4) {
                  me.phase = 'result_success'; me.timer = 0; me.success = true;
                  playSound('victory'); screenShake.add(8, 12);
                } else {
                  me.hanziTimer = MASTER_ENCOUNTER.HANZI_TIMER;
                }
              }
            }

            // Timeout → fail
            if (me.phase === 'testing' && me.hanziTimer <= 0) {
              me.results.push(false);
              me.phase = 'result_fail'; me.timer = 0; me.success = false;
              playSound('damage');
            }
          } else if (me.phase === 'result_success') {
            if (me.timer === 1) {
              // Remove vanished enemies permanently
              s.enemies = s.enemies.filter(e => !me.vanishedEnemyIds.includes(e.id));
              s.enemiesKilled += me.vanishedEnemyIds.length;
              // Gold celebration burst
              for (let i = 0; i < 30; i++) {
                particles.spawn('spark', me.masterX, me.masterY + 20, {
                  vx: (Math.random() - 0.5) * 10, vy: -2 - Math.random() * 6,
                  color: ['#FFD700', '#FFA500', '#FFE4B5'][Math.floor(Math.random() * 3)],
                  life: 60, size: 3 + Math.random() * 3,
                });
              }
              // Init potion at master's hand position
              me.potionDrop = { x: me.masterX, y: me.masterY - 60 };
            }
            if (me.timer >= MASTER_ENCOUNTER.RESULT_FRAMES) {
              // Potion drops from master to player
              me.phase = 'potion_drop'; me.timer = 0;
              me.potionDrop = { x: me.masterX, y: me.masterY - 60, targetX: s.px + s.pw / 2, targetY: s.py };
            }
          } else if (me.phase === 'potion_drop') {
            // Animate potion falling from master to player
            const t = Math.min(me.timer / MASTER_ENCOUNTER.POTION_DROP_FRAMES, 1);
            const ease = t * t * (3 - 2 * t); // smoothstep
            me.potionDrop.x = me.masterX + (me.potionDrop.targetX - me.masterX) * ease;
            me.potionDrop.y = (me.masterY - 60) + (me.potionDrop.targetY - (me.masterY - 60)) * ease - Math.sin(t * Math.PI) * 40; // arc
            if (me.timer >= MASTER_ENCOUNTER.POTION_DROP_FRAMES) {
              me.phase = 'drinking'; me.timer = 0;
              s.hp = s.maxHP; setPlayerHP(s.hp);
              playSound('heal');
              // Red healing particles burst from player
              for (let i = 0; i < 20; i++) {
                particles.spawn('spark', s.px + s.pw / 2, s.py + s.ph / 2, {
                  vx: (Math.random() - 0.5) * 6, vy: -1 - Math.random() * 4,
                  color: ['#ff4444', '#ff8888', '#ffaaaa'][Math.floor(Math.random() * 3)],
                  life: 50, size: 2 + Math.random() * 2,
                });
              }
              screenShake.add(4, 8);
            }
          } else if (me.phase === 'drinking') {
            // Player drinking animation — healing glow particles
            if (me.timer % 5 === 0 && me.timer < 60) {
              particles.spawn('spark', s.px + s.pw / 2, s.py + s.ph * 0.3, {
                vx: (Math.random() - 0.5) * 2, vy: -1 - Math.random() * 2,
                color: '#ff6666', life: 30, size: 2,
              });
            }
            if (me.timer >= MASTER_ENCOUNTER.DRINKING_FRAMES) {
              me.phase = 'ascending'; me.timer = 0;
            }
          } else if (me.phase === 'result_fail') {
            if (me.timer >= MASTER_ENCOUNTER.FAIL_FRAMES) {
              me.vanishedEnemyIds = []; // enemies reappear
              me.phase = 'ascending'; me.timer = 0;
            }
          } else if (me.phase === 'ascending') {
            me.masterY -= 3;
            if (me.timer >= MASTER_ENCOUNTER.ASCEND_FRAMES) {
              s.masterEncounter = null;
              camera.focusTimer = 0; camera.targetZoom = 1;
              camera.focusX = null; camera.focusY = null;
              // Resume gameplay music after master leaves
              musicEngine.crossfadeTo('playing', 0);
            }
          }
        }

        // Game over — cinematic death sequence
        if (s.hp <= 0 && !s.stageComplete && !s.masterEncounter) {
          playSound('gameover');
          s.stageComplete = true;
          s.deathSequence = true;
          s.deathFrame = 0;
          s.slowMo = 0.25;
          s.slowMoTimer = 999; // Don't auto-ramp back during death
          camera.focusOn(s.px + s.pw / 2, s.py + s.ph / 2, 1.3, 150, 0.025);
          screenShake.add(12, 20);
        }

        // ===== SCROLL COLLECTION (passive learning) =====
        s.scrolls.forEach((sc, i) => {
          // Dynamic collision based on scroll width (wider for longer hanzi)
          const scrollW = Math.max(40, 24 + (sc.hanzi?.length || 1) * 18);
          const scrollCenterX = sc.x + scrollW / 2;
          const scrollCenterY = sc.y + 19;  // Half of scrollH (38/2)
          if (!sc.collected && Math.abs(s.px + s.pw / 2 - scrollCenterX) < scrollW / 2 + 12 && Math.abs(s.py + s.ph / 2 - scrollCenterY) < 28) {
            playSound('collect');
            speakChinese(sc.hanzi);  // Pronounce the word!
            s.scrolls[i] = { ...sc, collected: true };
            s.collected.push(sc);

            // Buffer collected word — SRS only updates on stage completion
            s.pendingVocab = s.pendingVocab || [];
            if (!s.pendingVocab.some(v => v.id === sc.id)) {
              s.pendingVocab.push(sc);
            }

            // Show banner — persists until replaced by next scroll pickup or stage end (suppress during master)
            if (!s.masterEncounter) {
              setScrollBanners([{ ...sc, isNew: !sc.isReview, id: Date.now() }]);
            }
            // Tutorial: after first scroll, explain skills
            if (s.collected.length === 1 && !tutorialShown.current.skills) {
              tutorialShown.current.skills = true;
              const hint = isMobile
                ? 'Tap skill buttons to attack — hold to charge for more damage and bigger blasts!'
                : 'Press skill keys to attack — hold to charge for more damage and bigger blasts!';
              setTimeout(() => setTutorialHint(hint), 1500);
              setTimeout(() => setTutorialHint(null), 7500);
            }
          }
        });

        s.scrolls.forEach(sc => {
          if (!sc.collected && s.px > sc.x + 80) s.passed.add(sc.id);
          if (sc.collected) s.passed.delete(sc.id);
        });

        // ===== VOICE SHIELD BREAKING (push-to-talk) =====
        // Process recognized speech against visible enemy shields
        if (lastRecognizedWord) {
          const spokenWord = lastRecognizedWord;
          const alternatives = [...lastRecognizedAlternatives];
          lastRecognizedWord = null;
          lastRecognizedAlternatives = [];

          let matchFound = false;
          const screenLeft = s.camX;
          const screenRight = s.camX + W;

          s.enemies.forEach(e => {
            if (e.hp > 0 && e.shieldActive && e.shieldVocab) {
              const enemyLeft = e.x;
              const enemyRight = e.x + e.w;
              const isOnScreen = enemyRight > screenLeft && enemyLeft < screenRight;
              if (!isOnScreen) return;

              // Fuzzy match: check all alternatives against shield hanzi
              if (matchesVoiceInput(alternatives, e.shieldVocab.hanzi)) {
                matchFound = true;
                // Break shield via voice!
                e.shieldActive = false;
                e.shieldCooldown = 600;  // 10 seconds
                playSound('shield_break');
                speakChinese(e.shieldVocab.hanzi);  // Echo back the word

                // === TALISMAN SHATTER EFFECT (voice) ===
                const centerX = e.x + e.w / 2;
                const centerY = e.y + e.h / 2;
                const orbitAngle = s.frame * 0.015 + e.x * 0.01;
                const orbitRadius = e.type === 5 ? 30 : 38;
                const plateX = centerX + Math.cos(orbitAngle) * orbitRadius;
                const plateY = centerY - 8 + Math.sin(orbitAngle) * orbitRadius * 0.35;

                // Spawn shatter fragments (paper/wood pieces)
                for (let i = 0; i < 6; i++) {
                  particles.spawn('spark', plateX, plateY, {
                    vx: (Math.random() - 0.5) * 7,
                    vy: -2 - Math.random() * 4,
                    color: '#f5e6d3',
                    life: 35 + Math.random() * 15,
                  });
                }

                // Golden voice match burst
                for (let i = 0; i < 8; i++) {
                  particles.spawn('spark', plateX, plateY, {
                    vx: (Math.random() - 0.5) * 6,
                    vy: (Math.random() - 0.5) * 6,
                    color: '#ffdd00',
                    life: 40,
                  });
                }

                // Show voice feedback indicator
                s.voiceFeedback = { word: spokenWord, timer: 60, success: true };

                // For swarms, also deal damage since they only have 1 HP
                if (e.type === 5) {
                  e.hp = 0;
                  if (!e.dying) { e.dying = true; e.deathTimer = 45; handleEnemyKill(e); }
                }
              }
            }
          });

          // If no match on visible enemies, show missed feedback
          if (!matchFound) {
            s.voiceFeedback = { word: spokenWord, timer: 60, success: false };
          }
        }

        // Decay voice feedback timer
        if (s.voiceFeedback && s.voiceFeedback.timer > 0) {
          s.voiceFeedback.timer--;
        }

        // ===== ENEMY AI ===== (skipped during master encounter)
        if (!s.masterEncounter) {
        // Remove fully-dead enemies (death animation complete)
        s.enemies = s.enemies.filter(e => !(e.dying && e.deathTimer <= 0));

        s.enemies.forEach(e => {
          // Death animation processing (3-phase: flash → dissolve → burst)
          if (e.dying) {
            e.deathTimer--;
            // Phase 1 start: initial impact particles
            if (!e.deathParticlesSpawned) {
              e.deathParticlesSpawned = true;
              const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
              for (let i = 0; i < 10; i++) {
                particles.spawn('ink_splash', cx, cy, {
                  vx: (Math.random() - 0.5) * 6, vy: (Math.random() - 0.5) * 6 - 2,
                  color: ENEMY_TYPES[e.type]?.colors?.robe || '#555', size: 4 + Math.random() * 4,
                });
              }
            }
            // Phase 3 trigger: final explosion burst at frame 15
            if (e.deathTimer === 15) {
              const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
              spawnExplosion(cx, cy, ENEMY_TYPES[e.type]?.colors?.robe || '#555', 0.8);
            }
            // Dying enemies still need gravity so they don't float
            if (e.type !== 5) {
              e.vy += 0.4;
              e.y += e.vy;
              const _eDeathGroundY = getGroundY(e.x + e.w / 2, stage.heightmap);
              if (e.y + e.h > _eDeathGroundY) { e.y = _eDeathGroundY - e.h; e.vy = 0; }
            }
            return; // Skip AI while dying
          }
          if (e.hp <= 0) return;

          // Attack cooldown tick
          if (e.attackCooldown > 0) e.attackCooldown--;

          // ===== STATUS EFFECT PROCESSING =====
          // Burning (fire) - damage over time
          if (e.burning > 0) {
            e.burning--;
            e.burnTick--;
            if (e.burnTick <= 0) {
              e.hp -= STATUS_EFFECTS.burning.damage;
              e.burnTick = STATUS_EFFECTS.burning.tickInterval;
              // Fire particle
              particles.spawn('spark', e.x + e.w / 2 + (Math.random() - 0.5) * e.w, e.y + Math.random() * e.h, {
                vx: (Math.random() - 0.5) * 2,
                vy: -2 - Math.random() * 2,
                color: STATUS_EFFECTS.burning.particleColor,
              });
              if (e.hp <= 0 && !e.dying) { e.dying = true; e.deathTimer = 45; handleEnemyKill(e); }
            }
          }

          // Frozen (ice) - slow down movement
          if (e.frozen > 0) {
            e.frozen--;
            // Spawn ice crystal particles occasionally
            if (Math.random() < 0.1) {
              particles.spawn('dust', e.x + Math.random() * e.w, e.y + Math.random() * e.h, {
                color: STATUS_EFFECTS.frozen.particleColor,
              });
            }
          }

          // Stunned (stone) - completely stop movement
          if (e.stunned > 0) {
            e.stunned--;
            // Stone dust particles
            if (Math.random() < 0.05) {
              particles.spawn('dust', e.x + Math.random() * e.w, e.y + e.h, {
                color: STATUS_EFFECTS.stunned.particleColor,
              });
            }
          }

          // Electrified (lightning) - random twitches
          if (e.electrified > 0) {
            e.electrified--;
            e.ticTick--;
            if (e.ticTick <= 0) {
              e.ticTick = STATUS_EFFECTS.electrified.ticInterval;
              // Random twitch offset
              e.ticOffset = {
                x: (Math.random() - 0.5) * 8,
                y: (Math.random() - 0.5) * 4,
              };
              // Electric spark
              particles.spawn('spark', e.x + e.w / 2, e.y + e.h / 2, {
                vx: (Math.random() - 0.5) * 4,
                vy: (Math.random() - 0.5) * 4,
                color: STATUS_EFFECTS.electrified.particleColor,
              });
            } else if (e.ticTick > STATUS_EFFECTS.electrified.ticInterval - 5) {
              // Reset twitch after 5 frames
            } else {
              e.ticOffset = { x: 0, y: 0 };
            }
          } else {
            e.ticOffset = { x: 0, y: 0 };
          }

          // Skip AI if stunned
          if (e.stunned > 0) {
            // Still apply gravity for stunned enemies
            if (e.type !== 5) {
              e.vy += 0.4;
              e.y += e.vy;
              let stunnedOnPlat = false;
              for (const p of stage.platforms) {
                if (p.fallen || p.type === 'ground') continue; // Skip legacy ground platform
                if (e.x + e.w > p.x && e.x < p.x + p.w &&
                    e.y + e.h > p.y && e.y + e.h < p.y + p.h + e.vy + 5 && e.vy >= 0) {
                  e.y = p.y - e.h;
                  e.vy = 0;
                  stunnedOnPlat = true;
                  break;
                }
              }
              // Terrain ground collision for stunned enemies (prevents falling through ground)
              if (!stunnedOnPlat) {
                const stunnedGroundY = getGroundY(e.x + e.w / 2, stage.heightmap);
                if (e.y + e.h >= stunnedGroundY && e.vy >= 0) {
                  e.y = stunnedGroundY - e.h; e.vy = 0;
                }
              }
            }
            return;  // Skip all movement/AI
          }

          // Calculate movement speed multiplier from status effects
          const speedMult = e.frozen > 0 ? STATUS_EFFECTS.frozen.speedMult : 1;

          // Shield cooldown
          if (!e.shieldActive && e.shieldCooldown > 0) {
            e.shieldCooldown--;
            if (e.shieldCooldown <= 0) {
              // Regenerate shield with random skill
              const skillIdx = Math.floor(Math.random() * 4);
              e.shieldSkillIdx = skillIdx;
              e.shieldVocab = s.skills[skillIdx].vocab;
              e.shieldElement = s.skills[skillIdx].element;
              e.shieldActive = true;
            }
          }

          // Swarm buzz
          if (e.type === 5) {
            e.swarmBuzzTimer--;
            if (e.swarmBuzzTimer <= 0 && Math.abs(s.px - e.x) < 200) {
              playSound('skill_stone'); // Reuse as buzz
              e.swarmBuzzTimer = 90;
            }
          }

          // State machine (with attack system)
          e.stateTimer--;
          const dx = s.px - e.x;
          const ady = Math.abs(s.py - e.y);
          const atkCfg = ENEMY_ATTACKS[ENEMY_TYPES[e.type]?.name];

          if (e.attackState === 'telegraph') {
            e.attackTimer--;
            e.dir = dx > 0 ? 1 : -1;
            if (e.attackTimer <= 0) { e.attackState = 'attacking'; e.attackTimer = atkCfg.attack; e.attackHitDealt = false; }
          } else if (e.attackState === 'attacking') {
            e.attackTimer--;
            if (!e.attackHitDealt && e.attackTimer <= atkCfg.attack / 2) {
              e.attackHitDealt = true;
              if (atkCfg.projectile) {
                const projType = ENEMY_TYPES[e.type]?.name === 'archer' ? 'arrow' : 'kunai';
                s.enemyProjectiles.push({ x: e.x + e.w / 2, y: e.y + e.h / 2, vx: e.dir * atkCfg.projSpeed, damage: atkCfg.dmg, life: atkCfg.projLife, type: projType });
                playSound('kunai_throw');
              } else {
                playSound('enemy_attack');
                const hitDist = Math.abs((s.px + s.pw / 2) - (e.x + e.w / 2));
                if (hitDist < atkCfg.range && ady < 50 && s.iframes === 0) {
                  s.hp -= atkCfg.dmg; setPlayerHP(s.hp); s.iframes = 60;
                  s.pvx = (s.px < e.x ? -6 : 6); s.pvy = -5;
                  playSound('damage'); screenShake.add(6, 10);
                  camera.focusOn(s.px + s.pw / 2, s.py + s.ph / 2, 1.05, 12, 0.1);
                }
              }
            }
            if (e.attackTimer <= 0) { e.attackState = 'recovery'; e.attackTimer = atkCfg.recovery; }
          } else if (e.attackState === 'recovery') {
            e.attackTimer--;
            if (e.attackTimer <= 0) { e.attackState = null; e.attackCooldown = atkCfg.cd; e.state = 'chase'; e.stateTimer = 300; }
          } else {
            // Normal state machine (idle/alert/chase)
            if (e.state === 'idle') {
              if (Math.abs(dx) < e.alertRange && e.type !== 5) { e.state = 'alert'; e.stateTimer = 30; }
              else if (e.stateTimer <= 0) { e.dir *= -1; e.stateTimer = 120 + Math.random() * 60; }
            } else if (e.state === 'alert') {
              if (e.stateTimer <= 0) { e.state = 'chase'; e.stateTimer = 300; }
            } else if (e.state === 'chase') {
              if (Math.abs(dx) > e.alertRange * 2.5 && e.stateTimer <= 0) {
                // Only disengage if player is far AND timer expired
                e.state = 'idle'; e.stateTimer = 60;
              } else {
                e.dir = dx > 0 ? 1 : -1;
                // Renew chase timer while player is in range
                if (Math.abs(dx) < e.alertRange * 1.5) { e.stateTimer = Math.max(e.stateTimer, 120); }
                const effectiveRange = atkCfg ? (atkCfg.projectile ? atkCfg.range * 0.8 : atkCfg.range + 10) : 40;
                if (atkCfg && Math.abs(dx) < effectiveRange && e.attackCooldown <= 0 && ady < 60) {
                  e.attackState = 'telegraph'; e.attackTimer = atkCfg.telegraph;
                } else {
                  e.x += e.dir * e.chaseSpeed * speedMult;
                }
              }
            }
          }

          // Patrol movement (only when in idle state, no attack active)
          if (e.state === 'idle' && !e.attackState) {
            e.x += e.dir * e.spd * 0.5 * speedMult;
          }

          // ===== ENEMY GRAVITY & PLATFORM PHYSICS =====
          // Apply gravity (swarms float, others fall)
          if (e.type !== 5) {
            const ePrevFeetY = e.y + e.h;
            e.vy += 0.4;  // Gravity
            e.y += e.vy;

            // Platform collision detection
            let onPlatform = false;
            for (const p of stage.platforms) {
              if (p.fallen || p.type === 'ground') continue; // Skip legacy ground platform — terrain uses heightmap
              if (e.x + e.w <= p.x || e.x >= p.x + p.w) continue;
              if (e.vy >= 0 && ePrevFeetY <= p.y + 2 && e.y + e.h >= p.y) {
                e.y = p.y - e.h;
                e.vy = 0;
                onPlatform = true;
                // Carry enemy on moving platforms
                if (p.moving) {
                  const ePrevX = p.originX + Math.sin((s.frame - 1) * p.moveSpeed + p.movePhase) * p.amplitude;
                  const eCurrX = p.originX + Math.sin(s.frame * p.moveSpeed + p.movePhase) * p.amplitude;
                  e.x += eCurrX - ePrevX;
                }
                break;
              }
            }

            // Terrain collision for ALL enemies not currently on a platform
            const _eGroundY = getGroundY(e.x + e.w / 2, stage.heightmap);
            if (!onPlatform) {
              if (e.og) {
                // Ground-spawned enemies: always lock to terrain (up AND down)
                e.y = _eGroundY - e.h; e.vy = 0;
              } else if (e.y + e.h >= _eGroundY && e.vy >= 0) {
                // Platform-spawned enemies that fell off: land on terrain like normal physics
                e.y = _eGroundY - e.h; e.vy = 0;
              }
            }
          }

          // Horizontal boundary constraints - always apply to keep enemies on their platforms
          if (e.x < e.pL) { e.x = e.pL; e.dir = 1; }
          if (e.x > e.pR) { e.x = e.pR; e.dir = -1; }

          // Dialogue
          if (e.dlgDuration > 0) e.dlgDuration--;
          if (e.dlgDuration <= 0) e.showDlg = false;
          if ((e.state === 'alert' || e.state === 'chase') && !e.showDlg && Math.random() < 0.008 && e.type !== 5) {
            e.showDlg = true;
            e.dlg = ENEMY_DIALOGUES[Math.floor(Math.random() * ENEMY_DIALOGUES.length)];
            e.dlgDuration = 360;
          }

          // Contact with player (damage) — disabled during attack sequence (attacks handle their own damage)
          const overlapping = s.px + s.pw > e.x && s.px < e.x + e.w && s.py + s.ph > e.y && s.py < e.y + e.h;
          if (s.iframes === 0 && !e.attackState && overlapping) {
            s.hp--; setPlayerHP(s.hp); s.iframes = 60; playSound('damage');
            s.pvx = (s.px < e.x ? -6 : 6); s.pvy = -5;
            // Enemy staggers back after dealing contact damage
            e.attackCooldown = Math.max(e.attackCooldown || 0, 45);
            e.state = 'idle'; e.stateTimer = 45;
            e.x += (e.x < s.px ? -20 : 20); // Immediate separation
          }
          // Anti-overlap push — nudge enemy away from player during iframes
          if (s.iframes > 0 && overlapping && !e.attackState) {
            const pushDir = e.x < s.px + s.pw / 2 ? -1 : 1;
            e.x += pushDir * 3;
          }
        });

        // ===== ENEMY-TO-ENEMY SEPARATION (prevent overlapping) =====
        const aliveEnems = s.enemies.filter(e => e.hp > 0 && !e.dying);
        for (let i = 0; i < aliveEnems.length; i++) {
          const a = aliveEnems[i];
          for (let j = i + 1; j < aliveEnems.length; j++) {
            const b = aliveEnems[j];
            // Only separate enemies on the same vertical level (within 10px)
            if (Math.abs((a.y + a.h) - (b.y + b.h)) > 10) continue;
            const minDist = (a.w + b.w) * 0.45; // desired minimum gap
            const cx = (a.x + a.w / 2) - (b.x + b.w / 2);
            const dist = Math.abs(cx);
            if (dist < minDist) {
              // Soft push: stronger when more overlapped
              const overlap = minDist - dist;
              const push = Math.min(overlap * 0.15, 2); // gentle, capped at 2px/frame
              const dir = cx >= 0 ? 1 : -1;
              // Don't push if attacking or in telegraph
              if (!a.attackState) a.x += dir * push;
              if (!b.attackState) b.x -= dir * push;
              // Re-clamp to patrol bounds
              if (a.x < a.pL) a.x = a.pL;
              if (a.x > a.pR) a.x = a.pR;
              if (b.x < b.pL) b.x = b.pL;
              if (b.x > b.pR) b.x = b.pR;
            }
          }
        }

        // ===== SKILL PROJECTILES =====
        s.skillProjectiles = s.skillProjectiles.map(proj => {
          // Stagger delay for multi-shot skills
          if (proj.delay && proj.delay > 0) return { ...proj, delay: proj.delay - 1, life: proj.life };
          // Quake ring: stationary, just decrement life
          if (proj.type === 'quake_ring') return { ...proj, life: proj.life - 1 };
          // Homing: steer toward closest living enemy
          if (proj.type === 'homing') {
            let closest = null, closestDist = Infinity;
            s.enemies.forEach(e => {
              if (e.hp <= 0 || e.dying) return;
              const d = Math.sqrt((e.x + e.w / 2 - proj.x) ** 2 + (e.y + e.h / 2 - proj.y) ** 2);
              if (d < closestDist) { closestDist = d; closest = e; }
            });
            let { vx, vy } = proj;
            if (closest) {
              const tx = closest.x + closest.w / 2 - proj.x;
              const ty = closest.y + closest.h / 2 - proj.y;
              const dist = Math.sqrt(tx * tx + ty * ty) || 1;
              vx += (tx / dist) * proj.homingStrength;
              vy += (ty / dist) * proj.homingStrength;
              // Cap speed
              const spd = Math.sqrt(vx * vx + vy * vy);
              const maxSpd = 7 + (proj.chargeLevel || 1);
              if (spd > maxSpd) { vx = (vx / spd) * maxSpd; vy = (vy / spd) * maxSpd; }
            }
            return { ...proj, x: proj.x + vx, y: proj.y + (vy || 0), vx, vy, life: proj.life - 1 };
          }
          // Default: linear movement (supports vy for cone bolts)
          return { ...proj, x: proj.x + proj.vx, y: proj.y + (proj.vy || 0), life: proj.life - 1 };
        }).filter(proj => proj.life > 0 && proj.x > s.camX - 50 && proj.x < s.camX + W + 50 &&
          proj.y > -50 && proj.y < H + 50);

        s.skillProjectiles = s.skillProjectiles.filter(proj => {
          // Skip collision for quake rings (damage already dealt on spawn) and delayed projectiles
          if (proj.type === 'quake_ring' || (proj.delay && proj.delay > 0)) return true;
          if (proj.damage === 0) return true;
          let alive = true;
          // Wider hitbox for cone bolts and sword
          const hitW = proj.type === 'sword' ? 20 * (proj.size || 1) : (proj.type === 'bolt' ? 12 : 8);
          const hitH = proj.type === 'sword' ? 14 * (proj.size || 1) : (proj.type === 'bolt' ? 12 : 8);
          s.enemies.forEach(e => {
            if (!alive && !proj.piercing) return;
            if (e.hp <= 0 || e.dying) return;
            // Piercing: skip enemies already hit
            if (proj.piercing && proj.hitEnemies && proj.hitEnemies.has(e)) return;
            const hx = hitW / 2, hy = hitH / 2;
            if (proj.x + hx > e.x && proj.x - hx < e.x + e.w && proj.y + hy > e.y && proj.y - hy < e.y + e.h) {
              if (e.shieldActive) {
                if (proj.skillIdx === e.shieldSkillIdx) {
                  // Correct skill! Break shield with dramatic feedback
                  e.shieldActive = false;
                  playSound('shield_break');
                  speakChinese(e.shieldVocab?.hanzi || '');  // Pronounce the matched word!

                  // Elite double-shield: first break re-shields with different element
                  if (e.isElite && e.doubleShield && (e.shieldBreaks || 0) < 1) {
                    e.shieldBreaks = (e.shieldBreaks || 0) + 1;
                    // Pick a different skill for the second shield
                    let newIdx;
                    do { newIdx = Math.floor(Math.random() * 4); } while (newIdx === e.shieldSkillIdx);
                    e.shieldSkillIdx = newIdx;
                    e.shieldVocab = s.skills[newIdx].vocab;
                    e.shieldElement = s.skills[newIdx].element;
                    e.shieldActive = true; // immediately re-shield
                    e.shieldCooldown = 0;
                  } else {
                    e.shieldCooldown = 600;
                  }

                  // === TALISMAN SHATTER EFFECT ===
                  // Calculate where the talisman was orbiting
                  const centerX = e.x + e.w / 2;
                  const centerY = e.y + e.h / 2;
                  const orbitAngle = s.frame * 0.015 + e.x * 0.01;
                  const orbitRadius = e.type === 5 ? 30 : 38;
                  const plateX = centerX + Math.cos(orbitAngle) * orbitRadius;
                  const plateY = centerY - 8 + Math.sin(orbitAngle) * orbitRadius * 0.35;

                  // Spawn shatter fragments (paper/wood pieces)
                  for (let i = 0; i < 6; i++) {
                    particles.spawn('spark', plateX, plateY, {
                      vx: (Math.random() - 0.5) * 7,
                      vy: -2 - Math.random() * 4,
                      color: '#f5e6d3',  // Paper color
                      life: 35 + Math.random() * 15,
                    });
                  }
                  // Dark ink splatter
                  for (let i = 0; i < 4; i++) {
                    particles.spawn('spark', plateX, plateY, {
                      vx: (Math.random() - 0.5) * 5,
                      vy: (Math.random() - 0.5) * 5,
                      color: '#3a3028',
                      life: 25,
                    });
                  }

                  // === COMBAT FEEDBACK: Shield Break with explosion ===
                  screenShake.add(10, 15);
                  hitstop.trigger(5);

                  // Explosion at collision point
                  spawnExplosion(proj.x, proj.y, proj.element.color, 1.2);

                  // Deal damage (charged attacks do more)
                  const dmg = proj.damage || 1;
                  e.hp -= dmg;

                  // Hit explosion
                  spawnExplosion(e.x + e.w / 2, e.y + e.h / 2, proj.element.color, 0.6 + dmg * 0.2);

                  // === APPLY ELEMENTAL STATUS EFFECT ===
                  if (e.hp > 0) {
                    applyStatusEffect(e, proj.element.id);
                  }

                  if (e.hp <= 0 && !e.dying) { e.dying = true; e.deathTimer = 45; handleEnemyKill(e); }
                } else {
                  // Wrong skill - deflect with feedback
                  playSound('shield_deflect');
                  screenShake.add(4, 8);

                  // Small spark effect
                  for (let i = 0; i < 6; i++) {
                    particles.spawn('spark', proj.x, proj.y, {
                      vx: -proj.vx * 0.3 + (Math.random() - 0.5) * 3,
                      vy: (Math.random() - 0.5) * 3,
                    });
                  }

                }
                if (proj.piercing && proj.hitEnemies) { proj.hitEnemies.add(e); } else { alive = false; }
              } else {
                // No shield - direct damage with Dragon Ball explosion (charged = more damage)
                const dmg = proj.damage || 1;
                e.hp -= dmg;
                if (proj.piercing && proj.hitEnemies) { proj.hitEnemies.add(e); } else { alive = false; }
                playSound('hit');

                // === DRAGON BALL EXPLOSION on direct hit (bigger for charged) ===
                screenShake.add(4 + dmg * 2, 6 + dmg * 2);
                hitstop.trigger(3 + dmg);

                // Explosion at impact point (scaled by damage)
                spawnExplosion(proj.x, proj.y, proj.element.color, 0.5 + dmg * 0.2);

                // === APPLY ELEMENTAL STATUS EFFECT ===
                if (e.hp > 0) {
                  applyStatusEffect(e, proj.element.id);
                }

                if (e.hp <= 0 && !e.dying) {
                  // BIG explosion on kill
                  e.dying = true; e.deathTimer = 45;
                  screenShake.add(15, 20);
                  hitstop.trigger(8);
                  spawnExplosion(e.x + e.w / 2, e.y + e.h / 2, proj.element.color, 1.5);
                  handleEnemyKill(e);
                }
              }
            }
          });
          return alive;
        });

        // ===== ENEMY PROJECTILES =====
        s.enemyProjectiles = s.enemyProjectiles.map(proj => ({ ...proj, x: proj.x + proj.vx, life: proj.life - 1 }))
          .filter(proj => proj.life > 0 && proj.x > s.camX - 50 && proj.x < s.camX + W + 50);
        s.enemyProjectiles = s.enemyProjectiles.filter(proj => {
          if (s.iframes === 0 &&
              s.px + s.pw > proj.x - 4 && s.px < proj.x + 4 &&
              s.py + s.ph > proj.y - 4 && s.py < proj.y + 4) {
            s.hp -= proj.damage; setPlayerHP(s.hp); s.iframes = 60;
            s.pvx = (proj.vx > 0 ? 5 : -5); s.pvy = -4;
            playSound('damage'); screenShake.add(4, 8);
            camera.focusOn(s.px + s.pw / 2, s.py + s.ph / 2, 1.05, 12, 0.1);
            return false;
          }
          return true;
        });

        // ===== ENVIRONMENTAL HAZARDS =====
        if (s.hazards) {
          const playerCX = s.px + s.pw / 2;
          const playerCY = s.py + s.ph / 2;

          s.hazards.forEach(h => {
            // Shatter animation countdown
            if (h.shatterTimer >= 0) {
              h.shatterTimer--;
              return;
            }
            if (h.shattered || h.hp <= 0) return;

            if (h.type === 'boulder') {
              // Trigger boulder when player passes its triggerX
              if (!h.triggered && s.px > h.triggerX - 400) {
                h.triggered = true;
                // Spawn boulder off-screen right, at ground level
                const spawnRight = Math.min(h.triggerX + 300, s.stageW - 50);
                h.x = spawnRight;
                h.y = getGroundY(spawnRight, s.heightmap) - h.radius;
                h.vx = h.rollSpeed;
                playSound('enemy_attack');
              }
              if (!h.triggered) return;

              // Roll boulder
              h.x += h.vx;
              h.rotation += h.vx * 0.05;
              // Follow terrain
              const groundY = getGroundY(h.x, s.heightmap);
              h.y = groundY - h.radius;

              // Boulder → player collision
              const dx = playerCX - h.x;
              const dy = playerCY - h.y;
              const dist = Math.sqrt(dx * dx + dy * dy);
              if (dist < h.radius + 14 && s.iframes === 0) {
                s.hp -= 0.5; setPlayerHP(s.hp); s.iframes = 45;
                s.pvx = (s.px < h.x ? -7 : 7); s.pvy = -6;
                playSound('damage'); screenShake.add(8, 12);
              }

              // Remove if off left edge
              if (h.x < s.camX - 100) { h.shattered = true; }
            }

            if (h.type === 'barrier') {
              // Barrier → player blocking (push player back)
              const bLeft = h.x - 4, bRight = h.x + h.w + 4;
              if (s.px + s.pw > bLeft && s.px < bRight &&
                  s.py + s.ph > h.y && s.py < h.y + h.h) {
                // Push player out of barrier
                if (playerCX < h.x + h.w / 2) {
                  s.px = bLeft - s.pw;
                } else {
                  s.px = bRight;
                }
              }
            }
          });

          // Check skill projectiles vs hazards
          s.skillProjectiles.forEach(proj => {
            if (proj.damage === 0 || (proj.delay && proj.delay > 0)) return;
            s.hazards.forEach(h => {
              if (h.shattered || h.hp <= 0 || h.shatterTimer >= 0) return;
              if (h.type === 'boulder' && !h.triggered) return;

              // Collision check
              let hit = false;
              if (h.type === 'boulder') {
                const dx = proj.x - h.x;
                const dy = proj.y - h.y;
                hit = Math.sqrt(dx * dx + dy * dy) < h.radius + 10;
              } else if (h.type === 'barrier') {
                hit = proj.x > h.x - 8 && proj.x < h.x + h.w + 8 &&
                      proj.y > h.y && proj.y < h.y + h.h;
              }

              if (hit) {
                if (proj.skillIdx === h.skillIdx) {
                  // Correct skill → shatter!
                  h.hp = 0;
                  h.shattered = true;
                  h.shatterTimer = 30;
                  playSound('shield_break');
                  speakChinese(h.vocab?.hanzi || '');
                  screenShake.add(8, 12);
                  // Debris particles
                  const cx = h.type === 'boulder' ? h.x : h.x + h.w / 2;
                  const cy = h.type === 'boulder' ? h.y : h.y + h.h / 2;
                  for (let i = 0; i < 10; i++) {
                    particles.spawn('spark', cx, cy, {
                      vx: (Math.random() - 0.5) * 8,
                      vy: -2 - Math.random() * 5,
                      color: h.type === 'boulder' ? '#8b7355' : '#6a5a4a',
                      life: 30 + Math.random() * 20,
                    });
                  }
                  spawnExplosion(cx, cy, proj.element.color, 1.0);
                } else {
                  // Wrong skill → deflect
                  playSound('shield_deflect');
                  for (let i = 0; i < 4; i++) {
                    particles.spawn('spark', proj.x, proj.y, {
                      vx: -proj.vx * 0.3 + (Math.random() - 0.5) * 3,
                      vy: (Math.random() - 0.5) * 3,
                    });
                  }
                }
              }
            });
          });

          // Stone AOE also checks hazards
          s.skillProjectiles.forEach(proj => {
            if (proj.type !== 'quake_ring') return;
            s.hazards.forEach(h => {
              if (h.shattered || h.hp <= 0 || h.shatterTimer >= 0) return;
              if (h.type === 'boulder' && !h.triggered) return;
              const cx = h.type === 'boulder' ? h.x : h.x + h.w / 2;
              const cy = h.type === 'boulder' ? h.y : h.y + h.h / 2;
              const dist = Math.sqrt((cx - proj.x) ** 2 + (cy - proj.y) ** 2);
              if (dist < proj.radius && proj.skillIdx === h.skillIdx) {
                h.hp = 0; h.shattered = true; h.shatterTimer = 30;
                playSound('shield_break');
                speakChinese(h.vocab?.hanzi || '');
                for (let i = 0; i < 8; i++) {
                  particles.spawn('spark', cx, cy, {
                    vx: (Math.random() - 0.5) * 6, vy: -2 - Math.random() * 4,
                    color: '#8b7355', life: 25,
                  });
                }
              }
            });
          });
        }

        // ===== STAGE COMPLETE =====
        const allScrollsCollected = s.isEndless ? true : s.scrolls.every(sc => sc.collected);
        const allEnemiesDefeated = s.enemies.every(e => e.hp <= 0 && !e.dying);

        if (allScrollsCollected && allEnemiesDefeated && !s.stageComplete) {
          s.stageComplete = true;
          s.victoryTimer = 0;
          playSound('victory');
          // Play victory music track
          musicEngine.playTrack('victory');

          // Camera zoom on player for victory moment
          camera.focusOn(s.px + s.pw / 2, s.py + s.ph / 2, 1.12, 120, 0.04);
          s.slowMo = 0.3; s.slowMoTimer = 30;

          // Spawn celebratory gold particles
          for (let i = 0; i < 20; i++) {
            particles.spawn('spark', s.px + s.pw / 2 + (Math.random() - 0.5) * 60, s.py + (Math.random() - 0.5) * 40, {
              vx: (Math.random() - 0.5) * 6, vy: -2 - Math.random() * 4,
              color: ['#FFD700', '#FFA500', '#FF6347', '#FFE4B5'][Math.floor(Math.random() * 4)],
              size: 2 + Math.random() * 3,
            });
          }

          // Track stats on stage/wave completion
          const elapsed = Date.now() - (playTimeRef.current.lastTick || Date.now());
          setGameStats(prev => {
            const updated = {
              ...prev,
              stagesCompleted: (prev.stagesCompleted || 0) + 1,
              enemiesDefeated: (prev.enemiesDefeated || 0) + (s.enemiesKilled || 0),
              timePlayed: (prev.timePlayed || 0) + Math.round(elapsed / 1000),
              longestCombo: Math.max(prev.longestCombo || 0, s.maxCombo || 0),
              highestWave: s.isEndless ? Math.max(prev.highestWave || 0, (s.endlessWave || 1)) : (prev.highestWave || 0),
            };
            return updated;
          });

          if (s.isEndless) {
            s._endlessVictory = true;
            s._endlessNextWave = (s.endlessWave || 1) + 1;
            s._endlessCarriedKills = s.enemiesKilled || 0;
          } else {
            // Normal mode: commit SRS immediately
            const newMap = { ...srsMap };
            // Update SRS for collected scrolls (new words learned)
            if (s.pendingVocab && s.pendingVocab.length > 0) {
              s.pendingVocab.forEach(v => {
                const card = newMap[v.id] || newSrsCard();
                newMap[v.id] = sm2Update(card, 4);
              });
            }
            // Update SRS for skill vocab (reviewed words) — keeps them rotating
            if (s.skills) {
              s.skills.forEach(sk => {
                if (sk.vocab?.id && newMap[sk.vocab.id]) {
                  newMap[sk.vocab.id] = sm2Update(newMap[sk.vocab.id], 4);
                }
              });
            }
            setSrsMap(newMap);
            saveGame(stageNum + 1, newMap, gameStatsRef.current);
            setStageNum(stageNum + 1);
          }
        }

        } // end if (!s.masterEncounter) — enemy AI + stage complete guard

      }

      // Victory sequence frame-tracked timer (OUTSIDE stageComplete guard — must keep running after victory sets stageComplete=true)
      if (s.victoryTimer >= 0 && s.stageComplete && !s.deathSequence) {
        s.victoryTimer++;
        // Spawn ongoing celebratory particles
        if (s.victoryTimer % 6 === 0 && s.victoryTimer < 90) {
          for (let i = 0; i < 4; i++) {
            particles.spawn('spark', s.px + s.pw / 2 + (Math.random() - 0.5) * 80, s.py + (Math.random() - 0.5) * 50, {
              vx: (Math.random() - 0.5) * 5, vy: -1 - Math.random() * 3,
              color: ['#FFD700', '#FFA500', '#FF6347'][Math.floor(Math.random() * 3)],
              size: 2 + Math.random() * 2,
            });
          }
        }
        // Start fade to black (speed 0.08 ensures fully opaque before state transition at frame 130)
        if (s.victoryTimer === 70) {
          screenFade.fadeIn(0.08, '#000');
        }
        // Trigger state transition after fade
        if (s.victoryTimer >= 130) {
          if (s._endlessVictory) {
            setWaveTransition({ wave: s._endlessNextWave });
            const carriedKills = s._endlessCarriedKills;
            setTimeout(() => {
              const newSkills = selectStageSkills(ALL_VOCAB, srsMap, stageNum, hskLevels);
              setStageSkills(newSkills);
              skillsRef.current = newSkills;
              initState(newSkills, s._endlessNextWave);
              if (sRef.current) sRef.current.enemiesKilled = carriedKills;
              setWaveTransition(null);
            }, 500);
          } else {
            setReviewData([...s.collected]);
            preloadStageAudio(s.collected);
            setReviewRevealed(false);
            setReviewIntro(true);
            setGameState('review');
          }
          s.victoryTimer = -1; // Stop processing
        }
      }

      // Death sequence progression (OUTSIDE stageComplete guard — must keep running after death sets stageComplete=true)
      if (s.deathSequence) {
        if (s.deathFrame === 70) {
          screenFade.fadeIn(0.04, '#000');
        }
        if (s.deathFrame >= 110) {
          setGameState('gameover');
        }
      }

      // Scroll banners persist until replaced — no timer decrement needed

      // Camera (managed by CameraManager with zoom support)
      camera.update(s.px, s.stageW, W);
      s.camX = camera.x;

      // =========================================
      // RENDER - INK BRUSH STYLE
      // =========================================

      // Apply screen shake + camera zoom
      screenShake.update();
      const shakeOffset = screenShake.getOffset();
      camera.apply(ctx, W, H, shakeOffset);

      // === THEMED BACKGROUND based on stage (read from ref to stay in sync during wave transitions) ===
      const theme = LOCATION_THEMES[stage.themeIdx ?? ((stageNum - 1) % LOCATION_THEMES.length)];

      // Sky gradient based on theme
      const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
      skyGrad.addColorStop(0, theme.skyGrad[0]);
      skyGrad.addColorStop(0.4, theme.skyGrad[1]);
      skyGrad.addColorStop(1, theme.skyGrad[2]);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, H);

      // Subtle paper grain overlay
      ctx.globalAlpha = theme.isMoon ? 0.05 : 0.03;
      for (let px = 0; px < W; px += 8) {
        for (let py = 0; py < H; py += 8) {
          const noise = seededNoise(px * 0.08, py * 0.08, stageNum);
          if (noise > 0.6) {
            ctx.fillStyle = theme.isMoon ? 'rgba(255,255,255,0.1)' : `rgba(40,40,60,${noise * 0.03})`;
            ctx.fillRect(px, py, 3, 3);
          }
        }
      }
      ctx.globalAlpha = 1;

      // === SUN or MOON ===
      const sunX = 650 - s.camX * 0.02;
      const sunY = theme.isMoon ? 60 : 80;
      const sunSize = theme.isMoon ? 35 : 28;

      // Outer glow
      drawInkWash(ctx, sunX, sunY, sunSize * 2.5, theme.sunColor + '33', 0.2);

      // Sun/Moon body
      ctx.fillStyle = theme.sunColor + (theme.isMoon ? 'cc' : '66');
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunSize, 0, Math.PI * 2);
      ctx.fill();

      // Ink outline
      ctx.strokeStyle = theme.isMoon ? 'rgba(200,200,220,0.3)' : INK.inkLight;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunSize, 0, Math.PI * 2);
      ctx.stroke();

      // Moon craters (if night theme)
      if (theme.isMoon) {
        ctx.fillStyle = 'rgba(180,180,200,0.2)';
        ctx.beginPath();
        ctx.arc(sunX - 8, sunY - 5, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(sunX + 10, sunY + 8, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // === THEMED PARALLAX MOUNTAINS (Simplified: 3 layers, coarser stepping) ===
      const parallaxes = [0.02, 0.08, 0.18];
      const variances = [0.005, 0.01, 0.016];

      // Only render first 3 mountain layers (skip 4th if present)
      const mountainLayers = theme.mountains.slice(0, 3);

      mountainLayers.forEach((mtn, layerIdx) => {
        const offset = s.camX * parallaxes[layerIdx];

        ctx.fillStyle = mtn.color;
        ctx.beginPath();
        ctx.moveTo(-10, H);

        // Generate mountain silhouette (simplified: 2 peaks instead of 3)
        for (let x = -10; x <= W + 10; x += 6) {
          const worldX = x + offset;
          const variance = variances[layerIdx];

          // Simplified peak calculations (2 peaks only)
          let peak1, peak2;
          if (theme.name === '雪山圣境') {
            // Sharper peaks for snow mountains
            peak1 = Math.abs(Math.sin(worldX * variance * 0.8)) * mtn.height * 0.65;
            peak2 = Math.abs(Math.sin(worldX * variance * 1.5 + layerIdx)) * mtn.height * 0.35;
          } else if (theme.name === '丝路绿洲') {
            // Smooth dunes for desert
            peak1 = Math.sin(worldX * variance * 0.5) * mtn.height * 0.5;
            peak2 = Math.sin(worldX * variance * 1.2 + layerIdx * 0.5) * mtn.height * 0.4;
          } else {
            // Classic mountain shapes
            peak1 = Math.sin(worldX * variance) * mtn.height * 0.55;
            peak2 = Math.sin(worldX * variance * 2.3 + layerIdx) * mtn.height * 0.35;
          }

          const y = mtn.baseY - peak1 - peak2;
          ctx.lineTo(x, y);
        }

        ctx.lineTo(W + 10, H);
        ctx.closePath();
        ctx.fill();

        // Snow caps on snow theme (only farthest layer)
        if (theme.name === '雪山圣境' && layerIdx === 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.4)';
          ctx.beginPath();
          for (let x = -10; x <= W + 10; x += 8) {
            const worldX = x + offset;
            const variance = variances[layerIdx];
            const peak1 = Math.abs(Math.sin(worldX * variance * 0.8)) * mtn.height * 0.65;
            const baseY = mtn.baseY - peak1;
            if (x === -10) ctx.moveTo(x, baseY + 15);
            else ctx.lineTo(x, baseY + 12);
          }
          ctx.lineTo(W + 10, mtn.baseY + 40);
          ctx.lineTo(-10, mtn.baseY + 40);
          ctx.closePath();
          ctx.fill();
        }
      });

      // === THEME-SPECIFIC EFFECTS ===
      // Heavy mist for water town
      if (theme.features.includes('heavy_mist')) {
        drawInkWash(ctx, W * 0.2, 340, 180, 'rgba(220,230,240,0.5)', 0.5);
        drawInkWash(ctx, W * 0.5, 360, 200, 'rgba(210,220,235,0.4)', 0.4);
        drawInkWash(ctx, W * 0.8, 350, 150, 'rgba(215,225,238,0.45)', 0.45);
      }

      // Fireflies for night theme
      if (theme.features.includes('fireflies')) {
        for (let i = 0; i < 15; i++) {
          const fx = ((i * 137 + s.frame * 0.3) % W);
          const fy = 200 + Math.sin(s.frame * 0.02 + i) * 50 + (i * 13) % 150;
          const brightness = 0.3 + Math.sin(s.frame * 0.1 + i * 2) * 0.3;
          ctx.fillStyle = `rgba(255,255,150,${brightness})`;
          ctx.beginPath();
          ctx.arc(fx, fy, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Regular mist layers
      if (theme.features.includes('mist')) {
        drawInkWash(ctx, W * 0.2, 360, 120, INK.mist, 0.4);
        drawInkWash(ctx, W * 0.6, 370, 100, INK.mistLight, 0.3);
        drawInkWash(ctx, W * 0.85, 355, 80, INK.mist, 0.35);
      }

      // Falling leaves for autumn theme
      if (theme.features.includes('leaves') && Math.random() < 0.05) {
        particles.spawn('petal', s.camX + Math.random() * W, -10, {
          color: ['#cc6633', '#dd8844', '#bb5522', '#ee9955'][Math.floor(Math.random() * 4)],
          vy: 1 + Math.random(),
          vx: (Math.random() - 0.5) * 2,
        });
      }

      // === BAMBOO GROVES (ink style) ===
      const drawBamboo = (bx, height, sway, baseY) => {
        const by = baseY != null ? baseY : getGroundY(bx, s.heightmap);
        const segments = 6;
        const segH = height / segments;
        const swayAmount = Math.sin(s.frame * 0.02 + bx * 0.1) * sway;

        // Main stalk
        for (let i = 0; i < segments; i++) {
          const y1 = by - i * segH;
          const y2 = by - (i + 1) * segH;
          const xOffset = swayAmount * (i / segments);

          ctx.strokeStyle = i % 2 === 0 ? INK.jade : '#3a6a3a';
          ctx.lineWidth = 4 - i * 0.4;
          ctx.beginPath();
          ctx.moveTo(bx + xOffset * 0.7, y1);
          ctx.lineTo(bx + xOffset, y2);
          ctx.stroke();

          // Node ring
          if (i > 0 && i < segments - 1) {
            ctx.strokeStyle = '#2a5a2a';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(bx + xOffset - 3, y1);
            ctx.lineTo(bx + xOffset + 3, y1);
            ctx.stroke();
          }
        }

        // Leaves at top
        const topX = bx + swayAmount;
        const topY = by - height;
        ctx.fillStyle = INK.jade;
        for (let l = 0; l < 3; l++) {
          const angle = -0.8 + l * 0.4 + Math.sin(s.frame * 0.03 + bx + l) * 0.1;
          ctx.save();
          ctx.translate(topX, topY + l * 8);
          ctx.rotate(angle);
          ctx.beginPath();
          ctx.ellipse(12, 0, 15, 3, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      };

      // === CHERRY BLOSSOM TREES (ink style) ===
      const drawCherryTree = (tx, worldX, baseY) => {
        const by = baseY != null ? baseY : getGroundY(tx, s.heightmap);
        const trunkH = 100;

        // Trunk - brush stroke style
        ctx.strokeStyle = INK.ochre;
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tx + 15, by);
        ctx.quadraticCurveTo(tx + 12, by - trunkH * 0.5, tx + 18, by - trunkH * 0.7);
        ctx.stroke();

        // Branches
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(tx + 18, by - trunkH * 0.7);
        ctx.quadraticCurveTo(tx + 30, by - trunkH * 0.85, tx + 45, by - trunkH * 0.8);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(tx + 18, by - trunkH * 0.7);
        ctx.quadraticCurveTo(tx, by - trunkH * 0.9, tx - 15, by - trunkH * 0.85);
        ctx.stroke();

        // Blossom clusters (ink wash circles with pink tint)
        const blossomClusters = [
          { x: tx + 45, y: by - trunkH * 0.8, r: 25 },
          { x: tx - 15, y: by - trunkH * 0.85, r: 22 },
          { x: tx + 20, y: by - trunkH * 0.95, r: 28 },
          { x: tx + 5, y: by - trunkH * 0.75, r: 18 },
        ];

        blossomClusters.forEach(cluster => {
          // Soft pink wash
          drawInkWash(ctx, cluster.x, cluster.y, cluster.r, 'rgba(255,183,197,0.4)', 0.3);
          // Darker accent dots
          for (let d = 0; d < 8; d++) {
            const angle = (d / 8) * Math.PI * 2 + seededNoise(d, worldX, 55);
            const dist = cluster.r * 0.5 * (0.5 + seededNoise(d, worldX, 66) * 0.5);
            ctx.fillStyle = 'rgba(255,150,170,0.6)';
            ctx.beginPath();
            ctx.arc(cluster.x + Math.cos(angle) * dist, cluster.y + Math.sin(angle) * dist, 2, 0, Math.PI * 2);
            ctx.fill();
          }
        });

        // Spawn petals occasionally
        if (Math.random() < 0.03) {
          const cluster = blossomClusters[Math.floor(Math.random() * blossomClusters.length)];
          particles.spawn('petal', worldX + cluster.x - tx, cluster.y, {
            vx: -0.5 + Math.random() * 0.3,
            vy: 0.3 + Math.random() * 0.3,
          });
        }
      };

      ctx.translate(-s.camX, 0);

      // === GROUND (ink wash style, follows heightmap) ===
      // NOTE: ctx.translate(-s.camX, 0) is already applied above,
      // so all x-coords here are in WORLD space (no manual camX subtraction).
      const visL = Math.floor(s.camX / HEIGHTMAP_STEP) * HEIGHTMAP_STEP;
      const visR = Math.min(visL + W + HEIGHTMAP_STEP * 2, (s.heightmap ? (s.heightmap.hm.length - 1) * HEIGHTMAP_STEP : Infinity));
      const groundGrad = ctx.createLinearGradient(0, GROUND - 30, 0, H);
      groundGrad.addColorStop(0, INK.ochre);
      groundGrad.addColorStop(0.3, '#6a5a4a');
      groundGrad.addColorStop(1, '#4a3a2a');
      ctx.fillStyle = groundGrad;
      ctx.beginPath();
      ctx.moveTo(visL, getGroundY(visL, s.heightmap));
      for (let wx = visL; wx <= visR; wx += HEIGHTMAP_STEP) {
        ctx.lineTo(wx, getGroundY(wx, s.heightmap));
      }
      ctx.lineTo(visR, H + 10);
      ctx.lineTo(visL, H + 10);
      ctx.closePath();
      ctx.fill();

      // River sections (animated water)
      if (stage.riverSections) {
        stage.riverSections.forEach(rv => {
          if (rv.startX > visR || rv.endX < visL) return;
          const rLeft = Math.max(rv.startX, visL);
          const rRight = Math.min(rv.endX, visR);
          ctx.save();
          ctx.globalAlpha = 0.55;
          const waterGrad = ctx.createLinearGradient(0, GROUND - 5, 0, H);
          waterGrad.addColorStop(0, '#3b82f6');
          waterGrad.addColorStop(0.4, '#1e40af');
          waterGrad.addColorStop(1, '#0f172a');
          ctx.fillStyle = waterGrad;
          ctx.beginPath();
          ctx.moveTo(rLeft, getGroundY(rLeft, s.heightmap));
          for (let wx = rLeft; wx <= rRight; wx += HEIGHTMAP_STEP) {
            const gy = getGroundY(wx, s.heightmap);
            const wave = Math.sin(s.frame * 0.05 + wx * 0.02) * 2;
            ctx.lineTo(wx, gy + wave);
          }
          ctx.lineTo(rRight, H + 10);
          ctx.lineTo(rLeft, H + 10);
          ctx.closePath();
          ctx.fill();
          // Shimmer highlights
          ctx.globalAlpha = 0.2;
          ctx.strokeStyle = '#93c5fd';
          ctx.lineWidth = 1;
          for (let wx = rLeft + 20; wx < rRight - 20; wx += 35) {
            const gy = getGroundY(wx, s.heightmap);
            const shimmer = Math.sin(s.frame * 0.08 + wx * 0.05) * 8;
            ctx.beginPath();
            ctx.moveTo(wx + shimmer, gy + 2);
            ctx.lineTo(wx + shimmer + 12, gy + 2);
            ctx.stroke();
          }
          ctx.restore();
        });
      }

      // Puddles at valley bottoms
      if (stage.puddles) {
        stage.puddles.forEach(p => {
          if (p.x + p.w < visL || p.x > visR) return;
          const py = getGroundY(p.x + p.w / 2, s.heightmap);
          ctx.save();
          ctx.globalAlpha = 0.25;
          ctx.fillStyle = '#60a5fa';
          ctx.beginPath();
          ctx.ellipse(p.x + p.w / 2, py + 1, p.w / 2, 3, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 0.15;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.ellipse(p.x + p.w / 2 - 2, py, p.w / 4, 1.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        });
      }

      // Ink line following terrain contour
      const inkPts = [];
      for (let wx = visL; wx <= visR; wx += HEIGHTMAP_STEP * 2) {
        inkPts.push({ x: wx, y: getGroundY(wx, s.heightmap) + (Math.sin(wx * 0.3) * 0.5) });
      }
      drawBrushStroke(ctx, inkPts, { baseWidth: 2, color: INK.inkMedium, opacity: 0.6 });

      // Grass tufts following terrain
      for (let i = Math.floor(s.camX / 40) * 40; i < s.camX + W + 40; i += 40) {
        const grassBaseY = getGroundY(i, s.heightmap);
        const grassSway = Math.sin(s.frame * 0.03 + i * 0.1) * 2;
        ctx.strokeStyle = INK.jade;
        ctx.lineWidth = 1.5;
        ctx.lineCap = 'round';
        for (let g = 0; g < 3; g++) {
          ctx.beginPath();
          ctx.moveTo(i + g * 4, grassBaseY);
          ctx.quadraticCurveTo(i + g * 4 + grassSway, grassBaseY - 8, i + g * 4 + grassSway * 1.5, grassBaseY - 12 - g * 2);
          ctx.stroke();
        }
      }

      // === DRAW TREES (Cherry blossoms and Bamboo) ===
      stage.trees.forEach((tx, i) => {
        if (i % 3 === 0) {
          // Cherry blossom tree
          drawCherryTree(tx, tx);
        } else {
          // Bamboo cluster
          drawBamboo(tx, 70 + (i % 2) * 20, 3);
          drawBamboo(tx + 8, 60 + (i % 3) * 15, 4);
        }
      });

      // === LANTERNS (ink style, terrain-following) ===
      stage.lanterns.forEach(lx => {
        const ly = getGroundY(lx + 9, s.heightmap);
        // Pole
        ctx.strokeStyle = INK.inkDark;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(lx + 9, ly);
        ctx.lineTo(lx + 9, ly - 75);
        ctx.stroke();

        // Lantern body (ink outline with red fill)
        ctx.fillStyle = 'rgba(192,57,43,0.7)';
        ctx.beginPath();
        ctx.ellipse(lx + 9, ly - 85, 10, 14, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = INK.inkMedium;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Inner glow
        ctx.fillStyle = 'rgba(255,180,100,0.4)';
        ctx.beginPath();
        ctx.ellipse(lx + 9, ly - 85, 6, 9, 0, 0, Math.PI * 2);
        ctx.fill();

        // Tassel
        ctx.strokeStyle = INK.vermilion;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(lx + 9, ly - 71);
        ctx.lineTo(lx + 9, ly - 65);
        ctx.stroke();
      });

      // === THEME-SPECIFIC DECORATIONS (terrain-following) ===
      if (stage.decorations) {
        stage.decorations.forEach(d => {
          const dx = d.x;
          const scale = d.scale || 1;
          const gy = getGroundY(dx + 15, s.heightmap);

          switch (d.type) {
            // Guilin decorations
            case 'bamboo_cluster':
              drawBamboo(dx, 50 * scale, 4, gy);
              drawBamboo(dx + 6, 40 * scale, 3, gy);
              break;
            case 'stone_lantern':
              ctx.fillStyle = '#8a8a7a';
              ctx.fillRect(dx, gy - 35 * scale, 14, 35 * scale);
              ctx.fillRect(dx - 4, gy - 40 * scale, 22, 8);
              ctx.fillStyle = '#ffdd88';
              ctx.fillRect(dx + 3, gy - 32 * scale, 8, 6);
              break;
            case 'lotus_pond':
              ctx.fillStyle = 'rgba(100,150,180,0.4)';
              ctx.beginPath();
              ctx.ellipse(dx + 20, gy - 2, 25 * scale, 6, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#f0a0b0';
              ctx.beginPath();
              ctx.arc(dx + 15, gy - 6, 5 * scale, 0, Math.PI * 2);
              ctx.arc(dx + 28, gy - 5, 4 * scale, 0, Math.PI * 2);
              ctx.fill();
              break;

            // Autumn decorations
            case 'maple_tree':
              ctx.fillStyle = '#5a3a2a';
              ctx.fillRect(dx + 8, gy - 60 * scale, 8, 60 * scale);
              ctx.fillStyle = '#e05030';
              ctx.beginPath();
              ctx.arc(dx + 12, gy - 70 * scale, 25 * scale, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#ff6040';
              ctx.beginPath();
              ctx.arc(dx + 5, gy - 60 * scale, 15 * scale, 0, Math.PI * 2);
              ctx.fill();
              break;
            case 'fallen_leaves':
              ctx.fillStyle = '#d04020';
              for (let i = 0; i < 5; i++) {
                ctx.beginPath();
                ctx.ellipse(dx + i * 8, gy - 2, 4, 2, i * 0.5, 0, Math.PI * 2);
                ctx.fill();
              }
              break;
            case 'hay_bale':
              ctx.fillStyle = '#c4a050';
              ctx.beginPath();
              ctx.ellipse(dx + 15, gy - 12 * scale, 15 * scale, 12 * scale, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#8a7030';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(dx + 5, gy - 12 * scale);
              ctx.lineTo(dx + 25, gy - 12 * scale);
              ctx.stroke();
              break;
            case 'pumpkin':
              ctx.fillStyle = '#e07020';
              ctx.beginPath();
              ctx.ellipse(dx + 10, gy - 8 * scale, 10 * scale, 8 * scale, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#408030';
              ctx.fillRect(dx + 8, gy - 18 * scale, 4, 5);
              break;

            // Water Town decorations
            case 'willow_tree':
              ctx.fillStyle = '#4a3a2a';
              ctx.fillRect(dx + 10, gy - 70 * scale, 6, 70 * scale);
              ctx.strokeStyle = '#6a9a50';
              ctx.lineWidth = 1;
              for (let i = 0; i < 8; i++) {
                ctx.beginPath();
                ctx.moveTo(dx + 13, gy - 60 * scale);
                ctx.quadraticCurveTo(dx + 13 + (i - 4) * 8, gy - 30 * scale, dx + 13 + (i - 4) * 12, gy - 5);
                ctx.stroke();
              }
              break;
            case 'boat':
              ctx.fillStyle = '#6a5040';
              ctx.beginPath();
              ctx.moveTo(dx, gy - 5);
              ctx.lineTo(dx + 5, gy - 12);
              ctx.lineTo(dx + 35, gy - 12);
              ctx.lineTo(dx + 40, gy - 5);
              ctx.closePath();
              ctx.fill();
              break;
            case 'fishing_net':
              ctx.strokeStyle = '#8a7a6a';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(dx, gy);
              ctx.lineTo(dx + 10, gy - 30 * scale);
              ctx.lineTo(dx + 25, gy);
              ctx.stroke();
              for (let i = 1; i < 4; i++) {
                ctx.beginPath();
                ctx.moveTo(dx + i * 6, gy - i * 7);
                ctx.lineTo(dx + 25 - i * 4, gy - i * 7);
                ctx.stroke();
              }
              break;
            case 'bridge_post':
              ctx.fillStyle = '#5a4a40';
              ctx.fillRect(dx, gy - 40 * scale, 8, 40 * scale);
              ctx.fillStyle = '#7a6a5a';
              ctx.fillRect(dx - 2, gy - 42 * scale, 12, 5);
              break;

            // Snow decorations
            case 'snow_pine':
              ctx.fillStyle = '#4a3a30';
              ctx.fillRect(dx + 12, gy - 55 * scale, 6, 55 * scale);
              ctx.fillStyle = '#2a5a3a';
              for (let i = 0; i < 4; i++) {
                ctx.beginPath();
                ctx.moveTo(dx + 15, gy - 50 * scale + i * 12);
                ctx.lineTo(dx + 15 - 15 + i * 3, gy - 35 * scale + i * 12);
                ctx.lineTo(dx + 15 + 15 - i * 3, gy - 35 * scale + i * 12);
                ctx.closePath();
                ctx.fill();
              }
              // Snow on branches
              ctx.fillStyle = '#fff';
              ctx.fillRect(dx + 5, gy - 48 * scale, 20, 3);
              ctx.fillRect(dx + 8, gy - 36 * scale, 14, 2);
              break;
            case 'snowman':
              ctx.fillStyle = '#fff';
              ctx.beginPath();
              ctx.arc(dx + 12, gy - 10 * scale, 10 * scale, 0, Math.PI * 2);
              ctx.arc(dx + 12, gy - 25 * scale, 7 * scale, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#e07030';
              ctx.fillRect(dx + 10, gy - 26 * scale, 8, 3);
              break;
            case 'ice_rock':
              ctx.fillStyle = '#c0d0e0';
              ctx.beginPath();
              ctx.moveTo(dx, gy);
              ctx.lineTo(dx + 5, gy - 20 * scale);
              ctx.lineTo(dx + 20, gy - 15 * scale);
              ctx.lineTo(dx + 25, gy);
              ctx.closePath();
              ctx.fill();
              break;
            case 'icicle':
              ctx.fillStyle = '#d0e8f8';
              for (let i = 0; i < 4; i++) {
                ctx.beginPath();
                ctx.moveTo(dx + i * 6, gy - 25 * scale);
                ctx.lineTo(dx + i * 6 + 2, gy - 25 * scale);
                ctx.lineTo(dx + i * 6 + 1, gy - 10 - i * 3);
                ctx.closePath();
                ctx.fill();
              }
              break;

            // Desert decorations
            case 'cactus':
              ctx.fillStyle = '#4a8a40';
              ctx.fillRect(dx + 8, gy - 40 * scale, 10, 40 * scale);
              ctx.fillRect(dx, gy - 30 * scale, 8, 5);
              ctx.fillRect(dx, gy - 30 * scale, 5, 15);
              ctx.fillRect(dx + 18, gy - 25 * scale, 8, 5);
              ctx.fillRect(dx + 21, gy - 25 * scale, 5, 12);
              break;
            case 'palm_tree':
              ctx.fillStyle = '#6a5040';
              ctx.fillRect(dx + 10, gy - 50 * scale, 8, 50 * scale);
              ctx.fillStyle = '#5a9a40';
              for (let i = 0; i < 5; i++) {
                ctx.beginPath();
                ctx.moveTo(dx + 14, gy - 48 * scale);
                const angle = (i - 2) * 0.7;
                ctx.quadraticCurveTo(dx + 14 + Math.sin(angle) * 20, gy - 55 * scale, dx + 14 + Math.sin(angle) * 30, gy - 40 * scale);
                ctx.lineWidth = 3;
                ctx.strokeStyle = '#5a9a40';
                ctx.stroke();
              }
              break;
            case 'sand_dune':
              ctx.fillStyle = '#d8c090';
              ctx.beginPath();
              ctx.moveTo(dx, gy);
              ctx.quadraticCurveTo(dx + 20, gy - 15 * scale, dx + 40, gy);
              ctx.closePath();
              ctx.fill();
              break;
            case 'pottery':
              ctx.fillStyle = '#b07050';
              ctx.beginPath();
              ctx.ellipse(dx + 10, gy - 5, 10 * scale, 5 * scale, 0, Math.PI, 0);
              ctx.fill();
              ctx.fillRect(dx + 5, gy - 18 * scale, 10, 13 * scale);
              break;

            // Moonlit decorations
            case 'cherry_blossom':
              drawCherryTree(dx, dx, gy);
              break;
            case 'firefly_cluster':
              // Fireflies will be rendered as weather particles
              break;
            case 'moon_gate':
              ctx.strokeStyle = '#3a3a4a';
              ctx.lineWidth = 6;
              ctx.beginPath();
              ctx.arc(dx + 25, gy, 25 * scale, Math.PI, 0);
              ctx.stroke();
              break;
            case 'incense':
              ctx.fillStyle = '#5a4a3a';
              ctx.fillRect(dx + 8, gy - 25 * scale, 4, 25 * scale);
              ctx.fillStyle = '#8a7a6a';
              ctx.fillRect(dx + 5, gy - 28 * scale, 10, 5);
              // Smoke wisps
              ctx.strokeStyle = 'rgba(200,200,200,0.3)';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(dx + 10, gy - 30 * scale);
              ctx.quadraticCurveTo(dx + 15, gy - 40 * scale, dx + 8, gy - 50 * scale);
              ctx.stroke();
              break;

            // Default pine tree
            case 'pine_tree':
            default:
              ctx.fillStyle = '#4a3a2a';
              ctx.fillRect(dx + 10, gy - 50 * scale, 6, 50 * scale);
              ctx.fillStyle = '#3a6a3a';
              ctx.beginPath();
              ctx.moveTo(dx + 13, gy - 70 * scale);
              ctx.lineTo(dx - 5, gy - 30 * scale);
              ctx.lineTo(dx + 31, gy - 30 * scale);
              ctx.closePath();
              ctx.fill();
              break;
          }
        });
      }

      // === HOUSES (drawn behind platforms, theme-specific styles) ===
      stage.houses.forEach(h => {
        const hx = h.x;
        const hy = h.y;
        const theme = LOCATION_THEMES[h.themeIdx] || LOCATION_THEMES[0];
        const colors = theme.houseColors || { roof: '#6a4a3a', wall: '#a08060', wood: '#4a3020' };

        // Different house styles based on theme
        switch (h.style) {
          case 'pagoda':
          case 'temple':
          case 'shrine':
            // Pagoda/temple style with curved roof
            ctx.fillStyle = colors.wall;
            ctx.fillRect(hx + 5, hy + h.roofH - 5, h.w - 10, h.h - h.roofH + 5);
            ctx.fillStyle = colors.wood;
            ctx.fillRect(hx + 3, hy + h.roofH - 5, 4, h.h - h.roofH + 5);
            ctx.fillRect(hx + h.w - 7, hy + h.roofH - 5, 4, h.h - h.roofH + 5);
            ctx.fillRect(hx + h.w / 2 - 8, hy + h.h - 30, 16, 30);
            // Curved roof
            ctx.fillStyle = colors.roof;
            ctx.beginPath();
            ctx.moveTo(hx - 10, hy + h.roofH);
            ctx.quadraticCurveTo(hx + h.w / 2, hy - 5, hx + h.w + 10, hy + h.roofH);
            ctx.lineTo(hx + h.w + 5, hy + h.roofH + 5);
            ctx.quadraticCurveTo(hx + h.w / 2, hy + 5, hx - 5, hy + h.roofH + 5);
            ctx.closePath();
            ctx.fill();
            break;

          case 'canal_house':
          case 'stilt_house':
            // Water town style with stilts
            ctx.fillStyle = colors.wood;
            ctx.fillRect(hx + 10, hy + h.h - 15, 8, 20);  // Left stilt
            ctx.fillRect(hx + h.w - 18, hy + h.h - 15, 8, 20);  // Right stilt
            ctx.fillStyle = colors.wall;
            ctx.fillRect(hx, hy + h.roofH, h.w, h.h - h.roofH - 10);
            ctx.fillStyle = colors.wood;
            ctx.fillRect(hx + h.w / 2 - 8, hy + h.h - 35, 16, 25);
            // Sloped roof
            ctx.fillStyle = colors.roof;
            ctx.beginPath();
            ctx.moveTo(hx - 5, hy + h.roofH + 3);
            ctx.lineTo(hx + h.w / 2, hy);
            ctx.lineTo(hx + h.w + 5, hy + h.roofH + 3);
            ctx.closePath();
            ctx.fill();
            break;

          case 'cabin':
          case 'lodge':
            // Snowy cabin with snow on roof
            ctx.fillStyle = colors.wall;
            ctx.fillRect(hx, hy + h.roofH - 5, h.w, h.h - h.roofH + 5);
            ctx.strokeStyle = colors.wood;
            ctx.lineWidth = 1;
            for (let py = hy + h.roofH + 10; py < hy + h.h; py += 10) {
              ctx.beginPath();
              ctx.moveTo(hx, py);
              ctx.lineTo(hx + h.w, py);
              ctx.stroke();
            }
            ctx.fillStyle = colors.wood;
            ctx.fillRect(hx + h.w / 2 - 10, hy + h.h - 30, 20, 30);
            // Triangular roof with snow
            ctx.fillStyle = '#5a4a3a';
            ctx.beginPath();
            ctx.moveTo(hx - 8, hy + h.roofH);
            ctx.lineTo(hx + h.w / 2, hy - 8);
            ctx.lineTo(hx + h.w + 8, hy + h.roofH);
            ctx.closePath();
            ctx.fill();
            // Snow layer on roof
            ctx.fillStyle = colors.roof;
            ctx.beginPath();
            ctx.moveTo(hx - 6, hy + h.roofH - 2);
            ctx.lineTo(hx + h.w / 2, hy - 5);
            ctx.lineTo(hx + h.w + 6, hy + h.roofH - 2);
            ctx.lineTo(hx + h.w + 3, hy + h.roofH + 2);
            ctx.lineTo(hx + h.w / 2, hy);
            ctx.lineTo(hx - 3, hy + h.roofH + 2);
            ctx.closePath();
            ctx.fill();
            break;

          case 'adobe':
          case 'tent':
            // Desert adobe/tent style
            if (h.style === 'tent') {
              // Tent shape
              ctx.fillStyle = colors.roof;
              ctx.beginPath();
              ctx.moveTo(hx, hy + h.h);
              ctx.lineTo(hx + h.w / 2, hy);
              ctx.lineTo(hx + h.w, hy + h.h);
              ctx.closePath();
              ctx.fill();
              // Tent opening
              ctx.fillStyle = '#3a2a20';
              ctx.beginPath();
              ctx.moveTo(hx + h.w / 2 - 10, hy + h.h);
              ctx.lineTo(hx + h.w / 2, hy + h.h - 25);
              ctx.lineTo(hx + h.w / 2 + 10, hy + h.h);
              ctx.closePath();
              ctx.fill();
            } else {
              // Adobe flat-top style
              ctx.fillStyle = colors.wall;
              ctx.fillRect(hx, hy + 5, h.w, h.h - 5);
              // Flat roof
              ctx.fillStyle = colors.roof;
              ctx.fillRect(hx - 3, hy, h.w + 6, 8);
              // Door arch
              ctx.fillStyle = colors.wood;
              ctx.beginPath();
              ctx.arc(hx + h.w / 2, hy + h.h, 12, Math.PI, 0);
              ctx.fill();
            }
            break;

          case 'farmhouse':
          case 'barn':
            // Autumn farmhouse style
            ctx.fillStyle = colors.wall;
            ctx.fillRect(hx, hy + h.roofH - 5, h.w, h.h - h.roofH + 5);
            ctx.fillStyle = colors.wood;
            ctx.fillRect(hx + h.w / 2 - 12, hy + h.h - 35, 24, 35);
            // Barn roof
            ctx.fillStyle = colors.roof;
            ctx.beginPath();
            ctx.moveTo(hx - 5, hy + h.roofH);
            ctx.lineTo(hx + h.w / 2, hy - 10);
            ctx.lineTo(hx + h.w + 5, hy + h.roofH);
            ctx.closePath();
            ctx.fill();
            // Hay door for barn
            if (h.style === 'barn') {
              ctx.fillStyle = '#8B7355';
              ctx.fillRect(hx + h.w / 2 - 8, hy + h.roofH + 5, 16, 14);
            }
            break;

          default:
            // Default simple wooden house (bamboo_hut, simple)
            ctx.fillStyle = colors.wall;
            ctx.fillRect(hx, hy + h.roofH - 5, h.w, h.h - h.roofH + 5);
            ctx.strokeStyle = colors.wood;
            ctx.lineWidth = 1;
            for (let py = hy + h.roofH + 10; py < hy + h.h; py += 12) {
              ctx.beginPath();
              ctx.moveTo(hx, py);
              ctx.lineTo(hx + h.w, py);
              ctx.stroke();
            }
            ctx.fillStyle = colors.wood;
            ctx.fillRect(hx + h.w / 2 - 10, hy + h.h - 35, 20, 35);
            // Triangular roof
            ctx.fillStyle = colors.roof;
            ctx.beginPath();
            ctx.moveTo(hx - 8, hy + h.roofH);
            ctx.lineTo(hx + h.w / 2, hy - 5);
            ctx.lineTo(hx + h.w + 8, hy + h.roofH);
            ctx.closePath();
            ctx.fill();
        }
      });

      // === PLATFORMS (ink brush style with types) ===
      stage.platforms.slice(1).forEach(p => {
        // Skip fallen crumbling platforms and roof platforms
        if (p.fallen) return;
        if (p.type === 'roof') return;

        const pType = PLATFORM_TYPES[p.type] || PLATFORM_TYPES.wooden;

        // Apply shake offset for crumbling platforms
        const drawX = p.x + (p.shakeOffset || 0);
        const drawY = p.y;

        // One-way platforms: semi-transparent with dashed top
        if (p.oneWay) {
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = pType.color;
          ctx.fillRect(drawX, drawY, p.w, p.h);
          ctx.globalAlpha = 1;
          // Dashed top line to signal pass-through
          ctx.setLineDash([5, 4]);
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(drawX, drawY);
          ctx.lineTo(drawX + p.w, drawY);
          ctx.stroke();
          ctx.setLineDash([]);
          // Small upward arrows
          ctx.fillStyle = 'rgba(255,255,255,0.5)';
          for (let ax = drawX + 12; ax < drawX + p.w - 8; ax += 22) {
            ctx.beginPath();
            ctx.moveTo(ax, drawY - 2);
            ctx.lineTo(ax + 4, drawY - 7);
            ctx.lineTo(ax + 8, drawY - 2);
            ctx.closePath();
            ctx.fill();
          }
          return;
        }

        // Platform body (bridges draw individual planks instead)
        if (!p.isBridge) {
          ctx.fillStyle = pType.color;
          ctx.fillRect(drawX, drawY, p.w, p.h);

          // Top surface highlight
          ctx.fillStyle = pType.highlight;
          ctx.fillRect(drawX, drawY, p.w, 3);
        }

        // Crumbling platforms: crack lines when timer active
        if (p.crumble) {
          // Faint crack pattern (always visible to hint at fragility)
          ctx.strokeStyle = p.crumbleTimer >= 0 ? 'rgba(255,80,40,0.6)' : 'rgba(0,0,0,0.25)';
          ctx.lineWidth = p.crumbleTimer >= 0 ? 1.5 : 1;
          ctx.beginPath();
          ctx.moveTo(drawX + p.w * 0.2, drawY);
          ctx.lineTo(drawX + p.w * 0.35, drawY + p.h * 0.6);
          ctx.lineTo(drawX + p.w * 0.5, drawY + p.h);
          ctx.moveTo(drawX + p.w * 0.6, drawY);
          ctx.lineTo(drawX + p.w * 0.75, drawY + p.h * 0.5);
          ctx.stroke();
          // Warn tint when crumbling
          if (p.crumbleTimer >= 0) {
            ctx.fillStyle = `rgba(255,60,30,${Math.min(0.35, p.crumbleTimer * 0.007)})`;
            ctx.fillRect(drawX, drawY, p.w, p.h);
          }
        }

        // Type-specific decorations
        if (p.type === 'bamboo' && !p.crumble) {
          ctx.strokeStyle = '#3a6a3a';
          ctx.lineWidth = 1;
          for (let bx = drawX + 15; bx < drawX + p.w - 10; bx += 20) {
            ctx.beginPath();
            ctx.moveTo(bx, drawY);
            ctx.lineTo(bx, drawY + p.h);
            ctx.stroke();
          }
        } else if (p.type === 'stone' && !p.crumble) {
          ctx.strokeStyle = 'rgba(50,50,50,0.3)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(drawX + p.w * 0.3, drawY + 2);
          ctx.lineTo(drawX + p.w * 0.3, drawY + p.h - 2);
          ctx.moveTo(drawX + p.w * 0.6, drawY + 2);
          ctx.lineTo(drawX + p.w * 0.6, drawY + p.h - 2);
          ctx.stroke();
        }

        // Moving platforms: subtle glow + direction arrows
        if (p.moving) {
          ctx.shadowColor = '#4af';
          ctx.shadowBlur = 6;
          ctx.strokeStyle = 'rgba(80,180,255,0.5)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(drawX, drawY, p.w, p.h);
          ctx.shadowBlur = 0;
          // Small horizontal arrow indicators on sides
          ctx.fillStyle = 'rgba(80,180,255,0.45)';
          // Left arrow
          ctx.beginPath();
          ctx.moveTo(drawX - 3, drawY + p.h / 2);
          ctx.lineTo(drawX + 4, drawY + p.h / 2 - 4);
          ctx.lineTo(drawX + 4, drawY + p.h / 2 + 4);
          ctx.closePath(); ctx.fill();
          // Right arrow
          ctx.beginPath();
          ctx.moveTo(drawX + p.w + 3, drawY + p.h / 2);
          ctx.lineTo(drawX + p.w - 4, drawY + p.h / 2 - 4);
          ctx.lineTo(drawX + p.w - 4, drawY + p.h / 2 + 4);
          ctx.closePath(); ctx.fill();
        }

        // Ink outline
        drawInkOutline(ctx, [
          { x: drawX, y: drawY },
          { x: drawX + p.w, y: drawY },
          { x: drawX + p.w, y: drawY + p.h },
          { x: drawX, y: drawY + p.h },
        ], { color: INK.inkMedium, width: 1.5, wobble: 1 });

        // Support posts (only for floating non-special platforms, not bridges)
        if (!p.isBridge && !p.moving && !p.crumble && p.y < GROUND - 30) {
          ctx.fillStyle = pType.color;
          ctx.fillRect(drawX + 4, drawY + p.h, 4, 8);
          ctx.fillRect(drawX + p.w - 8, drawY + p.h, 4, 8);
        }

        // Bridge — elaborate rope bridge with posts, planks, and rope rails
        if (p.isBridge) {
          const postH = 28; // rope post height above deck
          const ropeSag = 8; // how much rope sags in the middle
          const plankCount = Math.floor(p.w / 10);

          // Vertical rope posts at both ends
          ctx.fillStyle = '#5a3a1a';
          ctx.fillRect(drawX - 2, drawY - postH, 5, postH + 2);
          ctx.fillRect(drawX + p.w - 3, drawY - postH, 5, postH + 2);
          // Post caps (carved knobs)
          ctx.fillStyle = '#7a5a2a';
          ctx.beginPath();
          ctx.arc(drawX + 0.5, drawY - postH - 2, 3.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(drawX + p.w - 0.5, drawY - postH - 2, 3.5, 0, Math.PI * 2);
          ctx.fill();

          // Top rope rails (left and right catenary)
          for (const ropeY of [drawY - postH + 2, drawY - postH + 10]) {
            ctx.strokeStyle = '#6a4a2a';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(drawX, ropeY);
            ctx.quadraticCurveTo(drawX + p.w / 2, ropeY + ropeSag, drawX + p.w, ropeY);
            ctx.stroke();
            // Rope texture (thin highlight)
            ctx.strokeStyle = 'rgba(180,150,100,0.3)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(drawX, ropeY - 1);
            ctx.quadraticCurveTo(drawX + p.w / 2, ropeY + ropeSag - 1, drawX + p.w, ropeY - 1);
            ctx.stroke();
          }

          // Vertical rope ties from rail to deck
          ctx.strokeStyle = '#5a4020';
          ctx.lineWidth = 1;
          const tieSpacing = p.w / (plankCount / 2);
          for (let tx = drawX + tieSpacing; tx < drawX + p.w - 5; tx += tieSpacing) {
            const t = (tx - drawX) / p.w;
            const sag1 = (drawY - postH + 2) + ropeSag * 4 * t * (1 - t);
            ctx.beginPath();
            ctx.moveTo(tx, sag1);
            ctx.lineTo(tx, drawY);
            ctx.stroke();
          }

          // Individual wooden planks (replace solid fill)
          ctx.fillStyle = '#8b6914';
          for (let i = 0; i < plankCount; i++) {
            const px = drawX + i * (p.w / plankCount) + 1;
            const pw = (p.w / plankCount) - 2;
            // Slight vertical offset for unevenness
            const wobble = Math.sin(i * 2.3) * 0.8;
            ctx.fillStyle = i % 3 === 0 ? '#7a5a10' : (i % 3 === 1 ? '#8b6914' : '#9a7a20');
            ctx.fillRect(px, drawY + wobble, pw, p.h - 1);
            // Plank gap line
            ctx.strokeStyle = 'rgba(0,0,0,0.3)';
            ctx.lineWidth = 0.5;
            ctx.beginPath();
            ctx.moveTo(px + pw, drawY + wobble);
            ctx.lineTo(px + pw, drawY + p.h - 1 + wobble);
            ctx.stroke();
          }

          // Worn nail dots on planks
          ctx.fillStyle = 'rgba(60,40,20,0.5)';
          for (let nx = drawX + 8; nx < drawX + p.w - 5; nx += 18) {
            ctx.beginPath();
            ctx.arc(nx, drawY + 3, 1, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(nx + 2, drawY + p.h - 4, 1, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      });

      // === UPDATE AND RENDER PARTICLES ===
      particles.update();
      particles.render(ctx, 0);  // Canvas already translated by -camX, so don't subtract again

      // Spawn ambient dust occasionally
      if (Math.random() < 0.02) {
        particles.spawn('dust', s.camX + Math.random() * W, 100 + Math.random() * 300);
      }

      // === PERSISTENT CLOUDS ===
      if (stage.clouds) {
        ctx.save();
        stage.clouds.forEach(c => {
          // Update cloud position (parallax: move slower than camera)
          c.x += c.speed;
          if (c.x - s.camX > W + 100) c.x = s.camX - 100 - c.w;
          if (c.x + c.w - s.camX < -100) c.x = s.camX + W + 100;
          const cx = c.x - s.camX * 0.3; // Parallax
          ctx.globalAlpha = c.opacity;
          ctx.fillStyle = '#e8e8e8';
          // Multi-ellipse soft cloud shape
          ctx.beginPath();
          ctx.ellipse(cx, c.y, c.w * 0.5, c.h * 0.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.ellipse(cx - c.w * 0.25, c.y + 2, c.w * 0.35, c.h * 0.4, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.ellipse(cx + c.w * 0.25, c.y + 1, c.w * 0.35, c.h * 0.35, 0, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.restore();
      }

      // === WEATHER EFFECTS (persistent particle system) ===
      if (theme.weather && stage.weatherParticles) {
        const weather = theme.weather;
        const wp = stage.weatherParticles;
        ctx.save();

        for (let i = 0; i < wp.length; i++) {
          const p = wp[i];
          // Update particle position
          p.x += p.vx;
          p.y += p.vy;
          p.life--;

          // Recycle dead particles
          if (p.life <= 0 || p.y > H + 10) {
            p.x = s.camX + Math.random() * W;
            p.y = -5 - Math.random() * 30;
            p.life = p.maxLife;
          }
          // Keep particles in visible range
          if (p.x < s.camX - 20) p.x = s.camX + W + Math.random() * 20;
          if (p.x > s.camX + W + 20) p.x = s.camX - Math.random() * 20;

          const screenX = p.x - s.camX;
          const alpha = Math.min(1, p.life / 30);

          switch (weather.type) {
            case 'snow':
              p.x += Math.sin(s.frame * 0.02 + p.phase) * 0.3; // drift
              ctx.fillStyle = `rgba(255,255,255,${(0.5 + Math.sin(p.phase + s.frame * 0.05) * 0.2) * alpha})`;
              ctx.beginPath();
              ctx.arc(screenX, p.y, p.size, 0, Math.PI * 2);
              ctx.fill();
              break;
            case 'rain':
              ctx.strokeStyle = `rgba(135,206,235,${0.35 * alpha})`;
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(screenX, p.y);
              ctx.lineTo(screenX + p.vx * 1.5, p.y + 12);
              ctx.stroke();
              break;
            case 'leaves':
              ctx.fillStyle = ['#e05030', '#ff8040', '#d04020', '#c06020'][Math.floor(p.phase * 10) % 4];
              ctx.save();
              ctx.translate(screenX, p.y);
              ctx.rotate(s.frame * 0.03 + p.phase);
              ctx.beginPath();
              ctx.ellipse(0, 0, 4, 2, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
              break;
            case 'sand':
              ctx.fillStyle = `rgba(222,184,135,${0.2 * alpha})`;
              ctx.beginPath();
              ctx.arc(screenX, p.y, p.size * 0.5, 0, Math.PI * 2);
              ctx.fill();
              break;
            case 'mist':
              ctx.fillStyle = `rgba(255,255,255,${0.06 * alpha})`;
              ctx.beginPath();
              ctx.ellipse(screenX, p.y, 30 + p.size * 10, 12, 0, 0, Math.PI * 2);
              ctx.fill();
              break;
            case 'fireflies':
              const pulse = 0.3 + Math.sin(s.frame * 0.1 + p.phase * 5) * 0.3;
              ctx.fillStyle = `rgba(255,255,136,${pulse * alpha})`;
              ctx.beginPath();
              ctx.arc(screenX, p.y, 2, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = `rgba(255,255,136,${pulse * 0.3 * alpha})`;
              ctx.beginPath();
              ctx.arc(screenX, p.y, 5, 0, Math.PI * 2);
              ctx.fill();
              break;
          }
        }
        ctx.restore();
      }

      s.scrolls.forEach(sc => { if (!sc.collected) drawScroll(ctx, sc, s.frame); });

      // ── Environmental Hazards Rendering ──
      if (s.hazards) {
        s.hazards.forEach(h => {
          if (h.shattered && h.shatterTimer < 0) return;

          if (h.type === 'barrier' && !h.shattered) {
            // Vocab Barrier: stone wall with hanzi carved on it
            const bx = h.x, by = h.y, bw = h.w, bh = h.h;
            // Shadow
            ctx.fillStyle = 'rgba(0,0,0,0.2)';
            ctx.fillRect(bx + 3, by + 3, bw, bh);
            // Stone body
            const stoneGrad = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
            stoneGrad.addColorStop(0, '#7a6a5a');
            stoneGrad.addColorStop(0.5, '#5a4a3a');
            stoneGrad.addColorStop(1, '#4a3a2a');
            ctx.fillStyle = stoneGrad;
            ctx.fillRect(bx, by, bw, bh);
            // Crack lines
            ctx.strokeStyle = 'rgba(0,0,0,0.25)';
            ctx.lineWidth = 0.5;
            ctx.beginPath();
            ctx.moveTo(bx + 4, by + bh * 0.3);
            ctx.lineTo(bx + bw - 4, by + bh * 0.35);
            ctx.moveTo(bx + 2, by + bh * 0.65);
            ctx.lineTo(bx + bw - 2, by + bh * 0.7);
            ctx.stroke();
            // Top bevel
            ctx.fillStyle = 'rgba(255,255,255,0.08)';
            ctx.fillRect(bx, by, bw, 3);
            // Element color glow at top
            if (h.element) {
              ctx.fillStyle = h.element.glowColor || 'rgba(200,150,50,0.3)';
              ctx.fillRect(bx - 2, by - 2, bw + 4, 4);
            }
            // Hanzi text on barrier
            if (h.vocab) {
              const hanzi = h.vocab.hanzi;
              const fontSize = hanzi.length <= 2 ? 14 : 10;
              ctx.save();
              ctx.translate(bx + bw / 2, by + bh / 2);
              ctx.rotate(-Math.PI / 2); // vertical text orientation
              ctx.font = `bold ${fontSize}px "Noto Serif SC", serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillStyle = 'rgba(0,0,0,0.4)';
              ctx.fillText(hanzi, 1, 1);
              ctx.fillStyle = '#fff';
              ctx.fillText(hanzi, 0, 0);
              ctx.restore();
            }
          }

          if (h.type === 'boulder' && h.triggered && !h.shattered) {
            // Rolling boulder with hanzi
            ctx.save();
            ctx.translate(h.x, h.y);
            // Boulder shadow (drawn before rotation so it stays flat on the ground)
            ctx.fillStyle = 'rgba(0,0,0,0.2)';
            ctx.beginPath();
            ctx.ellipse(3, h.radius + 4, h.radius * 0.9, 4, 0, 0, Math.PI * 2);
            ctx.fill();
            // Apply rotation for the boulder body and texture
            ctx.rotate(h.rotation);
            // Boulder body
            const boulderGrad = ctx.createRadialGradient(-h.radius * 0.3, -h.radius * 0.3, 0, 0, 0, h.radius);
            boulderGrad.addColorStop(0, '#9a8a7a');
            boulderGrad.addColorStop(0.6, '#6a5a4a');
            boulderGrad.addColorStop(1, '#4a3a2a');
            ctx.fillStyle = boulderGrad;
            ctx.beginPath();
            ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
            ctx.fill();
            // Stone texture lines
            ctx.strokeStyle = 'rgba(0,0,0,0.15)';
            ctx.lineWidth = 0.5;
            ctx.beginPath();
            ctx.arc(0, 0, h.radius * 0.6, 0.3, 2.1);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(0, 0, h.radius * 0.4, 3.5, 5.2);
            ctx.stroke();
            // Hanzi text on boulder
            if (h.vocab) {
              const hanzi = h.vocab.hanzi;
              const fontSize = hanzi.length <= 2 ? Math.min(16, h.radius) : Math.min(10, h.radius * 0.6);
              ctx.rotate(-h.rotation); // un-rotate for readable text
              ctx.font = `bold ${fontSize}px "Noto Serif SC", serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillStyle = 'rgba(0,0,0,0.4)';
              ctx.fillText(hanzi, 1, 1);
              ctx.fillStyle = '#fff';
              ctx.fillText(hanzi, 0, 0);
            }
            ctx.restore();
          }

          // Shatter animation
          if (h.shatterTimer >= 0 && h.shatterTimer < 30) {
            const t = 1 - h.shatterTimer / 30;
            const cx = h.type === 'boulder' ? h.x : h.x + h.w / 2;
            const cy = h.type === 'boulder' ? h.y : h.y + h.h / 2;
            ctx.globalAlpha = 1 - t;
            ctx.fillStyle = 'rgba(255,255,255,0.3)';
            ctx.beginPath();
            ctx.arc(cx, cy, 20 + t * 30, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
          }
        });
      }

      s.enemies.forEach(e => {
        if (e.hp <= 0 && !e.dying) return;
        // Skip vanished enemies during master encounter
        if (s.masterEncounter && s.masterEncounter.vanishedEnemyIds.includes(e.id) && !e.dying) return;

        // 3-phase death animation: flash → dissolve → burst
        if (e.dying) {
          const t = e.deathTimer;
          ctx.save();

          if (t > 40) {
            // Phase 1: Impact flash (frames 45-40) — white flash + scale pop
            const flashT = (45 - t) / 5;
            ctx.globalAlpha = 1;
            const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
            ctx.translate(cx, cy);
            ctx.scale(1 + flashT * 0.12, 1 + flashT * 0.12);
            ctx.translate(-cx, -cy);
            drawEnemy(ctx, e, s.frame, s.skills);
            // White flash overlay
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = `rgba(255,255,255,${0.6 * (1 - flashT)})`;
            ctx.fillRect(e.x - 4, e.y - 4, e.w + 8, e.h + 8);
            ctx.globalCompositeOperation = 'source-over';
          } else if (t > 15) {
            // Phase 2: Dissolve (frames 40-15) — slice displacement + fade
            const dissolveT = 1 - (t - 15) / 25;
            ctx.globalAlpha = 1 - dissolveT * 0.7;
            const sliceH = 4;
            for (let sy = 0; sy < e.h; sy += sliceH) {
              const offset = Math.sin(sy * 0.5 + s.frame * 0.3) * dissolveT * 14;
              ctx.save();
              ctx.beginPath();
              ctx.rect(e.x - 15, e.y + sy, e.w + 30, sliceH);
              ctx.clip();
              ctx.translate(offset, -dissolveT * sy * 0.18);
              drawEnemy(ctx, e, s.frame, s.skills);
              ctx.restore();
            }
            // Continuous rising ink particles
            if (s.frame % 3 === 0) {
              particles.spawn('ink_splash', e.x + Math.random() * e.w, e.y + Math.random() * e.h, {
                vx: (Math.random() - 0.5) * 4, vy: -1 - Math.random() * 3,
                color: ENEMY_TYPES[e.type]?.colors?.robe || '#555', size: 3 + Math.random() * 3,
              });
            }
          } else {
            // Phase 3: Final burst (frames 15-0) — rapid fade + expanding ink wash
            ctx.globalAlpha = (t / 15) * 0.3;
            drawEnemy(ctx, e, s.frame, s.skills);
            const burstT = 1 - t / 15;
            ctx.globalAlpha = 0.35 * (1 - burstT);
            drawInkWash(ctx, e.x + e.w / 2, e.y + e.h / 2, 35 * burstT,
              ENEMY_TYPES[e.type]?.colors?.robe || '#555', 0.3);
          }

          ctx.restore();
          return;
        }

        // Apply twitch offset for electrified enemies
        const drawX = e.x + (e.ticOffset?.x || 0);
        const drawY = e.y + (e.ticOffset?.y || 0);

        // Temporarily modify e.x/e.y for drawing
        const origX = e.x, origY = e.y;
        e.x = drawX; e.y = drawY;

        // === ELITE ENEMY AURA ===
        if (e.isElite) {
          const pulse = 0.15 + Math.sin(s.frame * 0.04) * 0.08;
          const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
          // Pulsing red aura glow
          ctx.save();
          ctx.globalAlpha = pulse;
          ctx.shadowColor = '#ff2200';
          ctx.shadowBlur = 20 + Math.sin(s.frame * 0.06) * 8;
          ctx.fillStyle = '#ff2200';
          ctx.beginPath();
          ctx.ellipse(cx, cy, e.w * 0.7, e.h * 0.6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // === ATTACK TELEGRAPH VISUAL ===
        if (e.attackState === 'telegraph') {
          const pulse = Math.sin(s.frame * 0.3) * 0.3 + 0.7;
          ctx.save();
          ctx.globalAlpha = pulse;
          ctx.fillStyle = '#ff4444';
          ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('⚠', e.x + e.w / 2, e.y - 18);
          ctx.textAlign = 'left'; ctx.globalAlpha = 1;
          // Red flash on body
          ctx.fillStyle = `rgba(255, 0, 0, ${Math.sin(s.frame * 0.3) * 0.15 + 0.1})`;
          ctx.fillRect(e.x - 2, e.y - 2, e.w + 4, e.h + 4);
          ctx.restore();
        }

        // === STATUS EFFECT VISUAL OVERLAYS ===
        ctx.save();

        // Frozen overlay - blue tint and ice crystals
        if (e.frozen > 0) {
          // Ice aura
          ctx.globalAlpha = 0.3 + Math.sin(s.frame * 0.1) * 0.1;
          ctx.fillStyle = STATUS_EFFECTS.frozen.color;
          ctx.fillRect(e.x - 3, e.y - 3, e.w + 6, e.h + 6);
          ctx.globalAlpha = 1;
        }

        // Burning overlay - flickering orange/red
        if (e.burning > 0) {
          const flicker = Math.sin(s.frame * 0.3) * 0.2 + 0.3;
          ctx.globalAlpha = flicker;
          ctx.fillStyle = STATUS_EFFECTS.burning.color;
          ctx.fillRect(e.x - 2, e.y - 2, e.w + 4, e.h + 4);
          ctx.globalAlpha = 1;
        }

        // Stunned overlay - gray stone effect
        if (e.stunned > 0) {
          ctx.globalAlpha = 0.4;
          ctx.fillStyle = STATUS_EFFECTS.stunned.color;
          ctx.fillRect(e.x - 2, e.y - 2, e.w + 4, e.h + 4);
          ctx.globalAlpha = 1;
        }

        // Electrified - yellow flashes
        if (e.electrified > 0 && e.ticTick > STATUS_EFFECTS.electrified.ticInterval - 5) {
          ctx.globalAlpha = 0.5;
          ctx.fillStyle = STATUS_EFFECTS.electrified.color;
          ctx.fillRect(e.x - 4, e.y - 4, e.w + 8, e.h + 8);
          ctx.globalAlpha = 1;
        }

        ctx.restore();

        drawEnemy(ctx, e, s.frame, s.skills);

        // Restore original position
        e.x = origX; e.y = origY;

        // === STATUS EFFECT ICONS above enemy ===
        let iconOffset = 0;
        const iconY = e.y - 24;
        const iconSize = 10;
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';

        if (e.burning > 0) {
          ctx.fillStyle = STATUS_EFFECTS.burning.color;
          ctx.fillText('🔥', e.x + e.w / 2 + iconOffset, iconY);
          iconOffset += iconSize;
        }
        if (e.frozen > 0) {
          ctx.fillStyle = STATUS_EFFECTS.frozen.color;
          ctx.fillText('❄', e.x + e.w / 2 + iconOffset, iconY);
          iconOffset += iconSize;
        }
        if (e.stunned > 0) {
          ctx.fillStyle = STATUS_EFFECTS.stunned.color;
          ctx.fillText('💫', e.x + e.w / 2 + iconOffset, iconY);
          iconOffset += iconSize;
        }
        if (e.electrified > 0) {
          ctx.fillStyle = STATUS_EFFECTS.electrified.color;
          ctx.fillText('⚡', e.x + e.w / 2 + iconOffset, iconY);
        }
        ctx.textAlign = 'left';

        // HP bar BELOW enemy
        if (e.type !== 5) {
          const hpBarW = e.isElite ? e.w + 16 : e.w + 4;
          const hpBarX = e.isElite ? e.x - 6 : e.x - 2;
          const hpBarH = e.isElite ? 8 : 6;
          ctx.fillStyle = '#222'; ctx.fillRect(hpBarX, e.y + e.h + 4, hpBarW, hpBarH);
          ctx.fillStyle = e.hp > e.maxHP * .3 ? (e.isElite ? '#ff3333' : '#e74c3c') : '#ff0000';
          ctx.fillRect(hpBarX + 2, e.y + e.h + 6, ((hpBarW - 4) * e.hp) / e.maxHP, hpBarH - 4);
        }
        // Elite title above enemy
        if (e.isElite && e.type !== 5) {
          const titleY = e.y - 28 - (iconOffset > 0 ? 12 : 0);
          ctx.save();
          ctx.font = 'bold 11px "Noto Serif SC", serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(0,0,0,0.7)';
          ctx.fillText(e.eliteTitle, e.x + e.w / 2 + 1, titleY + 1);
          ctx.fillStyle = '#ff4444';
          ctx.shadowColor = '#ff2200';
          ctx.shadowBlur = 6;
          ctx.fillText(e.eliteTitle, e.x + e.w / 2, titleY);
          ctx.restore();
        }
        if (e.state === 'alert' && e.type !== 5) {
          ctx.fillStyle = '#ffcc00'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('!', e.x + e.w / 2, e.y - 16 - (iconOffset > 0 ? 12 : 0)); ctx.textAlign = 'left';
        }
        // Dialogue bubble
        if (e.showDlg && e.type !== 5) {
          const isNewCry = !encounteredDialoguesRef.current.has(e.dlg.hanzi);
          ctx.font = 'bold 13px sans-serif';
          const tw1 = ctx.measureText(e.dlg.hanzi).width;
          ctx.font = '10px sans-serif';
          const tw2 = ctx.measureText(e.dlg.pinyin).width;
          const dw = Math.max(tw1, tw2) + 28;
          const dx = e.x + e.w / 2 - dw / 2, dy = e.y - 56;
          const alpha = e.dlgDuration < 60 ? e.dlgDuration / 60 : 1;
          ctx.globalAlpha = alpha;
          // Subtle golden glow for uncollected cries
          if (isNewCry) {
            const glowPulse = 0.25 + 0.15 * Math.sin(s.frame * 0.06);
            ctx.save();
            ctx.shadowColor = '#ffd700';
            ctx.shadowBlur = 10 + 4 * Math.sin(s.frame * 0.06);
            ctx.fillStyle = `rgba(255,215,0,${glowPulse})`;
            ctx.beginPath();
            ctx.moveTo(dx + 6, dy); ctx.lineTo(dx + dw - 6, dy); ctx.arc(dx + dw - 6, dy + 6, 6, -Math.PI/2, 0);
            ctx.lineTo(dx + dw, dy + 32); ctx.arc(dx + dw - 6, dy + 32, 6, 0, Math.PI/2);
            ctx.lineTo(dx + 6, dy + 38); ctx.arc(dx + 6, dy + 32, 6, Math.PI/2, Math.PI);
            ctx.lineTo(dx, dy + 6); ctx.arc(dx + 6, dy + 6, 6, Math.PI, -Math.PI/2); ctx.closePath(); ctx.fill();
            ctx.restore();
            ctx.globalAlpha = alpha;
          }
          ctx.fillStyle = 'rgba(0,0,0,0.9)';
          ctx.beginPath();
          ctx.moveTo(dx + 6, dy); ctx.lineTo(dx + dw - 6, dy); ctx.arc(dx + dw - 6, dy + 6, 6, -Math.PI/2, 0);
          ctx.lineTo(dx + dw, dy + 32); ctx.arc(dx + dw - 6, dy + 32, 6, 0, Math.PI/2);
          ctx.lineTo(dx + 6, dy + 38); ctx.arc(dx + 6, dy + 32, 6, Math.PI/2, Math.PI);
          ctx.lineTo(dx, dy + 6); ctx.arc(dx + 6, dy + 6, 6, Math.PI, -Math.PI/2); ctx.closePath(); ctx.fill();
          // Accent bar: golden for new cries, red for collected
          ctx.fillStyle = isNewCry ? '#ffd700' : '#ff6b6b'; ctx.fillRect(dx, dy, dw, 2);
          ctx.fillStyle = 'rgba(0,0,0,0.9)'; ctx.beginPath();
          ctx.moveTo(e.x + e.w / 2 - 5, dy + 38); ctx.lineTo(e.x + e.w / 2 + 5, dy + 38); ctx.lineTo(e.x + e.w / 2, dy + 46); ctx.fill();
          ctx.fillStyle = isNewCry ? '#ffd700' : '#fff'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(e.dlg.hanzi, e.x + e.w / 2, dy + 17);
          ctx.fillStyle = isNewCry ? '#ffe680' : '#ccc'; ctx.font = '10px sans-serif';
          ctx.fillText(e.dlg.pinyin, e.x + e.w / 2, dy + 31);
          ctx.textAlign = 'left'; ctx.globalAlpha = 1;
        }
      });

      if (s.iframes === 0 || s.frame % 4 < 2) {
        const playerPose = getPlayerPose(s.animState, s.animFrame, s.facing);
        drawPlayer(ctx, s.px, s.py, s.facing, s.grounded, s.frame, s.pvx, s.pvy, playerPose);
        // Running dust particles
        if (playerPose.dustSpawn && s.grounded) {
          particles.spawn('dust', s.px + s.pw / 2, s.py + s.ph, { count: 2 });
        }
      }

      // === CHINESE MASTER ENCOUNTER RENDERING ===
      if (s.masterEncounter) {
        const me = s.masterEncounter;
        // Enemy fade-out during descent (slower fade over 50 frames)
        if (me.phase === 'descending' && me.timer < 50) {
          const fadeAlpha = 1 - (me.timer / 50);
          s.enemies.forEach(e => {
            if (me.vanishedEnemyIds.includes(e.id) && e.hp > 0) {
              ctx.save(); ctx.globalAlpha = fadeAlpha;
              drawEnemy(ctx, e, s.frame, s.skills);
              ctx.restore();
            }
          });
        }
        // Enemy fade-in on fail
        if (me.phase === 'result_fail' && me.timer < MASTER_ENCOUNTER.FAIL_FRAMES) {
          const fadeAlpha = me.timer / MASTER_ENCOUNTER.FAIL_FRAMES;
          s.enemies.forEach(e => {
            if (me.vanishedEnemyIds.includes(e.id) && e.hp > 0) {
              ctx.save(); ctx.globalAlpha = fadeAlpha;
              drawEnemy(ctx, e, s.frame, s.skills);
              ctx.restore();
            }
          });
        }

        // Dramatic light pillar from sky during descent
        if (me.phase === 'descending') {
          const pillarAlpha = Math.min(0.3, me.timer / 60 * 0.3) * (0.7 + Math.sin(s.frame * 0.04) * 0.3);
          const pillarGrad = ctx.createLinearGradient(me.masterX, -20, me.masterX, me.masterY + 80);
          pillarGrad.addColorStop(0, `rgba(255,220,120,${pillarAlpha})`);
          pillarGrad.addColorStop(0.5, `rgba(255,200,80,${pillarAlpha * 0.5})`);
          pillarGrad.addColorStop(1, 'rgba(255,200,80,0)');
          ctx.fillStyle = pillarGrad;
          ctx.beginPath();
          ctx.moveTo(me.masterX - 30, -20);
          ctx.lineTo(me.masterX + 30, -20);
          ctx.lineTo(me.masterX + 20, me.masterY + 80);
          ctx.lineTo(me.masterX - 20, me.masterY + 80);
          ctx.closePath();
          ctx.fill();
        }

        // Golden particles streaming around master (more during descent)
        const particleRate = me.phase === 'descending' ? 2 : 4;
        if (s.frame % particleRate === 0) {
          particles.spawn('spark', me.masterX + (Math.random() - 0.5) * 60, me.masterY + (Math.random() - 0.5) * 40, {
            vx: (Math.random() - 0.5) * 2, vy: -1 - Math.random(),
            color: '#FFD700', life: 40, size: 2 + Math.random() * 2,
          });
        }
        // Draw the master
        drawChineseMaster(ctx, me, s.frame, s.skills);

        // Player "What the...?" speech bubble during early descent
        if (me.phase === 'descending' && me.timer >= MASTER_ENCOUNTER.PLAYER_SHOCK_FRAME && me.timer < MASTER_ENCOUNTER.MASTER_SPEECH_FRAME) {
          const shockAge = me.timer - MASTER_ENCOUNTER.PLAYER_SHOCK_FRAME;
          const shockFadeIn = Math.min(1, shockAge / 15);
          const shockFadeOut = Math.max(0, 1 - (shockAge - 80) / 20);
          const shockAlpha = shockFadeIn * shockFadeOut;
          if (shockAlpha > 0.01) {
            ctx.save();
            ctx.globalAlpha = shockAlpha;
            const shockText = me.shockLine || 'What the...?';
            ctx.font = 'bold 11px sans-serif';
            const textW = ctx.measureText(shockText).width;
            const pbw = Math.max(80, textW + 20), pbh = 24;
            const pbx = s.px + s.pw / 2 + pbw / 2 - 15, pby = s.py - 20;
            // Bubble
            ctx.fillStyle = 'rgba(255,255,255,0.95)';
            ctx.beginPath();
            ctx.moveTo(pbx - pbw / 2 + 5, pby - pbh / 2);
            ctx.lineTo(pbx + pbw / 2 - 5, pby - pbh / 2);
            ctx.quadraticCurveTo(pbx + pbw / 2, pby - pbh / 2, pbx + pbw / 2, pby - pbh / 2 + 5);
            ctx.lineTo(pbx + pbw / 2, pby + pbh / 2 - 5);
            ctx.quadraticCurveTo(pbx + pbw / 2, pby + pbh / 2, pbx + pbw / 2 - 5, pby + pbh / 2);
            ctx.lineTo(pbx - pbw / 2 + 5, pby + pbh / 2);
            ctx.quadraticCurveTo(pbx - pbw / 2, pby + pbh / 2, pbx - pbw / 2, pby + pbh / 2 - 5);
            ctx.lineTo(pbx - pbw / 2, pby - pbh / 2 + 5);
            ctx.quadraticCurveTo(pbx - pbw / 2, pby - pbh / 2, pbx - pbw / 2 + 5, pby - pbh / 2);
            ctx.closePath();
            ctx.fill();
            // Tail toward player
            ctx.beginPath();
            ctx.moveTo(pbx - pbw / 2 + 5, pby + pbh / 2);
            ctx.lineTo(pbx - pbw / 2 - 6, pby + pbh / 2 + 8);
            ctx.lineTo(pbx - pbw / 2 + 18, pby + pbh / 2);
            ctx.closePath();
            ctx.fill();
            // Border
            ctx.strokeStyle = 'rgba(0,0,0,0.15)';
            ctx.lineWidth = 0.8;
            ctx.stroke();
            // Text
            ctx.fillStyle = '#1a1a2e';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(shockText, pbx, pby);
            ctx.textAlign = 'left';
            ctx.textBaseline = 'alphabetic';
            ctx.restore();
          }
        }
      }

      // Skill projectiles
      s.skillProjectiles.forEach(proj => {
        drawSkillProjectile(ctx, proj, s.frame);
      });

      // Enemy projectiles (kunai, arrows, etc.)
      s.enemyProjectiles.forEach(proj => {
        ctx.save();
        ctx.translate(proj.x, proj.y);
        ctx.rotate(proj.vx > 0 ? 0 : Math.PI);
        if (proj.type === 'arrow') {
          // Arrow shaft
          ctx.fillStyle = '#8a7a50';
          ctx.fillRect(-8, -0.8, 18, 1.6);
          // Arrowhead
          ctx.fillStyle = '#707070';
          ctx.beginPath();
          ctx.moveTo(14, 0); ctx.lineTo(10, -3); ctx.lineTo(10, 3);
          ctx.closePath(); ctx.fill();
          // Fletching
          ctx.fillStyle = '#c03020';
          ctx.beginPath();
          ctx.moveTo(-8, 0); ctx.lineTo(-11, -3); ctx.lineTo(-8, -1);
          ctx.moveTo(-8, 0); ctx.lineTo(-11, 3); ctx.lineTo(-8, 1);
          ctx.fill();
        } else {
          // Kunai (ninja throwing knife)
          ctx.fillStyle = '#444';
          ctx.beginPath();
          ctx.moveTo(8, 0); ctx.lineTo(-4, -3); ctx.lineTo(-4, 3);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#8b4513';
          ctx.fillRect(-6, -1.5, 4, 3);
        }
        ctx.restore();
      });

      ctx.restore();

      // ===== HUD — MODERN MINIMAL FLOATING PILLS =====
      {
      const mob = isMobileRef.current;
      const sa = safeAreaRef.current;
      const hudPad = (mob ? 10 : 8) + sa.left;
      const hudY = (mob ? 10 : 8) + sa.top;
      const hudPadR = (mob ? 10 : 8) + sa.right;
      const pillR = mob ? 12 : 10;

      // Helper: draw rounded pill background
      const drawPill = (px, py, pw, ph, alpha = 0.35) => {
        ctx.fillStyle = `rgba(0,0,0,${alpha})`;
        ctx.beginPath();
        ctx.roundRect(px, py, pw, ph, ph / 2);
        ctx.fill();
      };

      // --- LEFT: HP dots in a pill ---
      const dotR = mob ? 5 : 4;
      const dotGap = mob ? 14 : 12;
      const hpPillW = s.maxHP * dotGap + (mob ? 12 : 10);
      const hpPillH = mob ? 22 : 18;
      drawPill(hudPad, hudY, hpPillW, hpPillH);

      for (let i = 0; i < s.maxHP; i++) {
        const cx = hudPad + (mob ? 10 : 8) + i * dotGap;
        const cy = hudY + hpPillH / 2;
        if (i < s.hp) {
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.arc(cx, cy, dotR, 0, Math.PI * 2);
          ctx.fill();
          // Tiny highlight
          ctx.fillStyle = 'rgba(255,255,255,0.4)';
          ctx.beginPath();
          ctx.arc(cx - 1, cy - 1, dotR * 0.4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.15)';
          ctx.beginPath();
          ctx.arc(cx, cy, dotR, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // --- CENTER: Scroll + Enemy counters side by side ---
      const rem = s.scrolls.filter(sc => !sc.collected).length;
      const tot = s.scrolls.length;
      const collected = tot - rem;
      const scrollsDone = collected >= tot;
      const killedEnemies = s.enemiesKilled || 0;
      const totalEnemies = s.totalEnemyCount || (s.enemies ? s.enemies.length : 0);
      const enemiesDone = !s.isEndless && totalEnemies > 0 && killedEnemies >= totalEnemies;

      const scrollStr = `📜 ${collected}/${tot}`;
      const enemyStr = s.isEndless ? `💀 ${killedEnemies}` : `💀 ${killedEnemies}/${totalEnemies}`;
      ctx.font = mob ? 'bold 13px sans-serif' : 'bold 11px sans-serif';
      const scrollTW = ctx.measureText(scrollStr).width;
      const enemyTW = ctx.measureText(enemyStr).width;
      const counterGap = mob ? 8 : 6;
      const scrollPillW = scrollTW + (mob ? 18 : 14);
      const enemyPillW = enemyTW + (mob ? 18 : 14);
      const counterPillH = mob ? 22 : 18;
      const totalCounterW = scrollPillW + counterGap + enemyPillW;
      const scrollPillX = W / 2 - totalCounterW / 2;
      const enemyPillX = scrollPillX + scrollPillW + counterGap;

      // Scroll pill
      drawPill(scrollPillX, hudY, scrollPillW, counterPillH);
      ctx.fillStyle = scrollsDone ? '#4ade80' : '#fff';
      ctx.textAlign = 'center';
      ctx.fillText(scrollStr, scrollPillX + scrollPillW / 2, hudY + counterPillH / 2 + (mob ? 4.5 : 4));

      // Enemy pill
      drawPill(enemyPillX, hudY, enemyPillW, counterPillH);
      ctx.fillStyle = enemiesDone ? '#4ade80' : '#fff';
      ctx.textAlign = 'center';
      ctx.fillText(enemyStr, enemyPillX + enemyPillW / 2, hudY + counterPillH / 2 + (mob ? 4.5 : 4));
      ctx.textAlign = 'left';

      // Missed warning (below counters)
      if (s.passed.size > 0 && s.frame % 60 < 40) {
        ctx.fillStyle = '#fca5a5';
        ctx.font = mob ? 'bold 10px sans-serif' : 'bold 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${s.passed.size} missed`, W / 2, hudY + counterPillH + (mob ? 12 : 10));
        ctx.textAlign = 'left';
      }

      // --- RIGHT: Stage pill (no color dot, generous spacing) ---
      const _hskEnabled = getEnabledHskLevels(stageNum, hskLevels);
      const hskLabel = _hskEnabled.size === 3 ? 'HSK1-3' : [..._hskEnabled].sort().map(l => l).join('+');
      const hskPrefix = _hskEnabled.size === 3 ? hskLabel : `HSK${hskLabel}`;
      const stageStr = s.isEndless ? `${hskPrefix}  ∞ W${s.endlessWave || 1}` : `${hskPrefix}  第${stageNum}關`;
      ctx.font = mob ? 'bold 12px sans-serif' : 'bold 10px sans-serif';
      const stageTW = ctx.measureText(stageStr).width;
      const stagePillW = stageTW + (mob ? 24 : 20);
      const stagePillH = mob ? 22 : 18;
      const stagePillX = W - hudPadR - stagePillW;
      drawPill(stagePillX, hudY, stagePillW, stagePillH);

      // Stage text (centered in pill)
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.fillText(stageStr, stagePillX + stagePillW / 2, hudY + stagePillH / 2 + (mob ? 4 : 3.5));
      ctx.textAlign = 'left';

      // === PROGRESS BAR (thin, bottom) ===
      const progH = mob ? 3 : 2;
      const progY = H - progH - 1 - sa.bottom;
      const progW = W;
      const progFill = progW * (s.px / s.stageW);

      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(0, progY, progW, progH);

      if (progFill > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.fillRect(0, progY, progFill, progH);
      }
      }

      // ===== SKILL BAR (INK BRUSH STYLE) — hidden on mobile (touch overlay has buttons) =====
      if (!isMobileRef.current) {
      const skillBarH = 42;  // Reduced from 52
      const skillBarY = H - 52;  // Moved down since bar is shorter
      const skillBarW = 380;
      const skillBarX = W / 2 - skillBarW / 2;

      // Paper background for skill bar
      ctx.fillStyle = INK.paper;
      ctx.fillRect(skillBarX, skillBarY, skillBarW, skillBarH);

      // Paper texture
      for (let px = skillBarX; px < skillBarX + skillBarW; px += 6) {
        for (let py = skillBarY; py < skillBarY + skillBarH; py += 6) {
          if (seededNoise(px * 0.1, py * 0.1, 22) > 0.75) {
            ctx.fillStyle = INK.inkFaint;
            ctx.fillRect(px, py, 2, 2);
          }
        }
      }

      // Brush frame
      drawBrushFrame(ctx, skillBarX, skillBarY, skillBarW, skillBarH, { strokeWidth: 2.5, color: INK.inkDark });

      const skillSlotH = 32;  // Reduced from 40
      s.skills.forEach((sk, i) => {
        const sx = skillBarX + 12 + i * 92;
        const sy = skillBarY + 5;
        const elem = sk.element;
        const onCooldown = sk.cooldown > 0;
        const cdRatio = onCooldown ? sk.cooldown / SKILL_COOLDOWN : 0;
        const isCharging = s.chargingSkill === i;

        // Skill slot paper
        ctx.fillStyle = onCooldown ? INK.paperDark : (isCharging ? '#fff8e8' : INK.paperLight);
        ctx.fillRect(sx, sy, 80, skillSlotH);

        // Element-colored border (ink wash style)
        if (!onCooldown) {
          drawInkWash(ctx, sx + 40, sy + skillSlotH / 2, isCharging ? 40 : 30, elem.glowColor, isCharging ? 0.4 : 0.2);
        }

        // Brush stroke border
        ctx.strokeStyle = onCooldown ? INK.inkLight : elem.color;
        ctx.lineWidth = onCooldown ? 1 : (isCharging ? 3 : 2);
        ctx.strokeRect(sx, sy, 80, skillSlotH);

        // Key number (in circle) - smaller
        ctx.fillStyle = onCooldown ? INK.inkLight : elem.color;
        ctx.beginPath();
        ctx.arc(sx + 10, sy + 10, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(sk.key, sx + 10, sy + 13);

        // PINYIN instead of Hanzi (so player must recognize hanzi on enemies)
        ctx.fillStyle = onCooldown ? INK.inkLight : INK.inkSolid;
        // Auto-shrink font for long pinyin to fit 80px slot
        let pinyinFont = 12;
        ctx.font = `bold ${pinyinFont}px sans-serif`;
        while (pinyinFont > 8 && ctx.measureText(sk.vocab.pinyin).width > 55) {
          pinyinFont--;
          ctx.font = `bold ${pinyinFont}px sans-serif`;
        }
        ctx.fillText(sk.vocab.pinyin, sx + 48, sy + 14);

        // === MASTERY STARS (1-5 stars based on SRS repetitions) ===
        const stars = sk.masteryStars || 0;
        const starY = sy + 26;
        for (let star = 0; star < 5; star++) {
          ctx.fillStyle = star < stars
            ? (onCooldown ? '#aa9966' : INK.gold)
            : (onCooldown ? '#ccc' : '#ddd');
          ctx.font = '7px sans-serif';
          ctx.fillText('★', sx + 26 + star * 9, starY);
        }
        ctx.textAlign = 'left';

        // === CHARGE INDICATOR (when holding skill key) ===
        if (isCharging && s.chargeStart > 0) {
          const chargeTime = Date.now() - s.chargeStart;
          const chargeProgress = Math.min(1, chargeTime / 600);  // Full charge at 600ms
          const chargeLevel = chargeTime > 600 ? 3 : (chargeTime > 200 ? 2 : 1);

          // Charge bar background
          ctx.fillStyle = 'rgba(0,0,0,0.3)';
          ctx.fillRect(sx, sy + skillSlotH, 80, 5);

          // Charge bar fill (color changes with level)
          const chargeColors = ['#aaa', elem.color, '#ffdd00', '#fff'];
          ctx.fillStyle = chargeColors[chargeLevel];
          ctx.fillRect(sx, sy + skillSlotH, 80 * chargeProgress, 5);

          // Level indicators (2 dots at 200ms and 600ms thresholds)
          ctx.fillStyle = chargeLevel >= 2 ? '#fff' : '#666';
          ctx.beginPath();
          ctx.arc(sx + 80 * (200/600), sy + skillSlotH + 2.5, 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = chargeLevel >= 3 ? '#fff' : '#666';
          ctx.beginPath();
          ctx.arc(sx + 80, sy + skillSlotH + 2.5, 2, 0, Math.PI * 2);
          ctx.fill();

          // Pulsing glow effect at max charge
          if (chargeLevel === 3) {
            const pulse = Math.sin(s.frame * 0.3) * 0.3 + 0.7;
            ctx.strokeStyle = `rgba(255,255,255,${pulse})`;
            ctx.lineWidth = 3;
            ctx.strokeRect(sx - 2, sy - 2, 84, skillSlotH + 10);
          }
        }

        // Cooldown effect: thin bar at bottom of skill slot
        if (onCooldown) {
          // Cooldown bar background (thin, at bottom)
          const barH = 3;
          const barY = sy + skillSlotH - barH;
          ctx.fillStyle = 'rgba(0,0,0,0.3)';
          ctx.fillRect(sx, barY, 80, barH);

          // Cooldown bar fill (shrinks as cooldown progresses)
          ctx.fillStyle = elem.color;
          ctx.fillRect(sx, barY, 80 * cdRatio, barH);

          // Slight darkening overlay on the skill when on cooldown
          ctx.fillStyle = 'rgba(40,40,60,0.25)';
          ctx.fillRect(sx, sy, 80, skillSlotH);
        }
      });
      } // end skill bar (!isMobile)

      // ===== PUSH-TO-TALK LISTENING INDICATOR =====
      if (voiceModeEnabled) {
        ctx.globalAlpha = 0.7 + 0.3 * Math.sin(s.frame * 0.1);
        ctx.fillStyle = 'rgba(50,150,50,0.8)';
        const listenW = 100, listenH = 22;
        const listenX = W / 2 - listenW / 2, listenY = 130;
        ctx.beginPath();
        ctx.roundRect(listenX, listenY, listenW, listenH, 6);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🎤 Listening...', W / 2, listenY + 15);
        ctx.globalAlpha = 1;
        ctx.textAlign = 'left';
      }

      // ===== VOICE FEEDBACK (shows recognized word) =====
      if (s.voiceFeedback && s.voiceFeedback.timer > 0) {
        const vf = s.voiceFeedback;
        const vfAlpha = Math.min(1, vf.timer / 20);
        ctx.globalAlpha = vfAlpha;

        const vfX = W / 2;
        const vfY = 160;

        // Background
        ctx.fillStyle = vf.success ? 'rgba(50,150,50,0.9)' : 'rgba(150,50,50,0.9)';
        {
          const rx = vfX - 60, ry = vfY - 20, rw = 120, rh = 45, rr = 8;
          ctx.beginPath();
          ctx.moveTo(rx + rr, ry); ctx.lineTo(rx + rw - rr, ry); ctx.arc(rx + rw - rr, ry + rr, rr, -Math.PI/2, 0);
          ctx.lineTo(rx + rw, ry + rh - rr); ctx.arc(rx + rw - rr, ry + rh - rr, rr, 0, Math.PI/2);
          ctx.lineTo(rx + rr, ry + rh); ctx.arc(rx + rr, ry + rh - rr, rr, Math.PI/2, Math.PI);
          ctx.lineTo(rx, ry + rr); ctx.arc(rx + rr, ry + rr, rr, Math.PI, -Math.PI/2); ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = vf.success ? '#8f8' : '#f88';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        // Recognized word
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 18px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`"${vf.word}"`, vfX, vfY + 2);

        // Status
        ctx.font = '10px sans-serif';
        ctx.fillStyle = vf.success ? '#bfb' : '#fbb';
        ctx.fillText(vf.success ? '✓ 匹配成功!' : '✗ 没有匹配', vfX, vfY + 18);

        ctx.globalAlpha = 1;
        ctx.textAlign = 'left';
      }

      // Scroll banners now rendered as JSX (see below canvas)

      // ===== CINEMATIC OVERLAYS (screen space, after all game rendering) =====
      // Death desaturation overlay
      if (s.deathSequence) {
        const desat = Math.min(1, s.deathFrame / 60) * 0.55;
        ctx.fillStyle = `rgba(15,5,5,${desat})`;
        ctx.fillRect(0, 0, W, H);

        // Red vignette during death
        const vigAlpha = Math.min(0.4, s.deathFrame / 80 * 0.4);
        const vig = ctx.createRadialGradient(W / 2, H / 2, W * 0.2, W / 2, H / 2, W * 0.7);
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, `rgba(80,0,0,${vigAlpha})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, W, H);
      }

      // Victory golden overlay
      if (s.victoryTimer >= 0 && s.victoryTimer < 90) {
        const glowT = Math.min(1, s.victoryTimer / 30);
        ctx.fillStyle = `rgba(255,240,180,${0.08 * glowT})`;
        ctx.fillRect(0, 0, W, H);
      }

      // Screen fade (smooth transitions — canvas + UI overlay)
      screenFade.update();
      screenFade.draw(ctx, W, H);
      if (uiFadeRef.current) uiFadeRef.current.style.opacity = screenFade.alpha;

      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [gameState, stageNum, srsMap, handleEnemyKill, hskLevels]);

  // ============================================================
  // SKILL SELECT SCREEN (Mobile-friendly grid layout)
  // ============================================================
  // Responsive container: mobile fills entire screen, desktop keeps 16:9 box
  const landscapeContainer = isMobile ? "w-screen h-[100dvh]" : "w-full max-w-[800px] mx-auto";
  const landscapeStyle = isMobile ? {} : {
    aspectRatio: `${BASE_W} / ${BASE_H}`,
    maxHeight: '100dvh',
  };

  // Auth loading screen
  if (authLoading) {
    return (
      <div className="w-screen h-[100dvh] bg-slate-900 flex flex-col items-center justify-center gap-4" style={{ padding: 'env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px)' }}>
        <h1 className="text-3xl font-bold text-amber-400" style={{ textShadow: '0 0 30px rgba(255,200,0,0.5)' }}>汉字侠</h1>
        <div className="text-stone-400 text-sm">Loading...</div>
      </div>
    );
  }

  // Login gate — require Google sign-in (guests bypass)
  if (!user && !isGuest) {
    return (
      <div className="w-screen h-[100dvh] bg-slate-900 flex flex-col items-center justify-center gap-6" style={{ padding: 'calc(32px + env(safe-area-inset-top, 0px)) calc(32px + env(safe-area-inset-right, 0px)) calc(32px + env(safe-area-inset-bottom, 0px)) calc(32px + env(safe-area-inset-left, 0px))' }}>
        <div className="text-center">
          <h1 className="text-4xl md:text-5xl font-bold text-amber-400 mb-2" style={{ textShadow: '0 0 30px rgba(255,200,0,0.5)' }}>汉字侠</h1>
          <p className="text-amber-200 text-lg">Hanzi Samurai</p>
          <p className="text-stone-500 text-sm mt-1">HSK 1-3 • {ALL_VOCAB.length} Words</p>
        </div>
        <button
          onClick={() => {
            signInWithGoogle().then((result) => {
              // Popup flow returns UserCredential; redirect flow returns undefined (handled on reload)
              if (result?.user) console.log('Popup sign-in OK:', result.user.displayName);
            }).catch(e => {
              console.error('Sign-in failed:', e.code, e.message);
              if (e.code === 'auth/unauthorized-domain') {
                alert(`This domain is not authorized for sign-in.\n\nDomain: ${window.location.hostname}\n\nAdd it to Firebase Console → Authentication → Settings → Authorized domains.`);
              } else if (e.code === 'auth/popup-blocked' || e.code === 'auth/cancelled-popup-request') {
                // Already falls back to redirect in firebase.js
              } else if (e.code !== 'auth/popup-closed-by-user') {
                alert(`Sign-in failed: ${e.message}`);
              }
            });
          }}
          className="flex items-center gap-3 px-6 py-3 bg-white text-slate-800 font-bold rounded-lg hover:bg-stone-100 transition-all text-base shadow-lg"
        >
          <svg width="20" height="20" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>
          Sign in with Google
        </button>
        <p className="text-stone-600 text-xs mt-2">Progress syncs across all your devices</p>
        <button
          onClick={() => {
            setIsGuest(true);
            const local = loadGame();
            if (local) { setSrsMap(local.srsMap); setStageNum(local.stageNum); if (local.stats) setGameStats(local.stats); if (local.encounteredDialogues) setEncounteredDialogues(local.encounteredDialogues); if (local.hskLevels) setHskLevels(local.hskLevels); }
          }}
          className="text-stone-500 hover:text-stone-300 text-sm underline transition-colors mt-2"
        >
          Continue as Guest
        </button>
      </div>
    );
  }

  // Portrait orientation gate — only the menu is allowed in portrait
  if (isMobile && isPortrait && gameState !== 'menu' && gameState !== 'hskSelect' && gameState !== 'intro' && gameState !== 'vocabulary' && gameState !== 'stats') {
    return (
      <div className="w-screen h-[100dvh] bg-slate-900 flex flex-col items-center justify-center gap-4 text-center" style={{ padding: 'calc(32px + env(safe-area-inset-top, 0px)) calc(32px + env(safe-area-inset-right, 0px)) calc(32px + env(safe-area-inset-bottom, 0px)) calc(32px + env(safe-area-inset-left, 0px))' }}>
        <div className="text-6xl" style={{ animation: 'rotatePhone 2s ease-in-out infinite' }}>📱</div>
        <h2 className="text-xl font-bold text-amber-400">Rotate Your Device</h2>
        <p className="text-stone-400 text-sm">This game is best played in landscape mode</p>
        <style>{`@keyframes rotatePhone { 0%,100% { transform: rotate(0deg); } 50% { transform: rotate(90deg); } }`}</style>
      </div>
    );
  }

  // ============================================================
  // HSK LEVEL SELECTION (shown on new game before intro)
  // ============================================================
  if (gameState === 'hskSelect') {
    const hskData = [
      { level: 1, label: '初', subtitle: 'Beginner', totalWords: 497, color: '#4a8a2e', bgColor: '#1a2e12', borderColor: '#5a9a3e', desc: 'Essential words for daily life' },
      { level: 2, label: '中', subtitle: 'Intermediate', totalWords: 1245, color: '#2e7a9a', bgColor: '#12222e', borderColor: '#3e8aaa', desc: 'HSK 1 + 2 — expand your conversation' },
      { level: 3, label: '高', subtitle: 'Advanced', totalWords: 2194, color: '#9a2e7a', bgColor: '#2e1228', borderColor: '#aa3e8a', desc: 'HSK 1 + 2 + 3 — full vocabulary' },
    ];
    // Determine which level is currently selected (cumulative: selecting N enables 1..N)
    const selectedMax = hskLevels ? (hskLevels[2] ? 3 : hskLevels[1] ? 2 : hskLevels[0] ? 1 : 0) : 0;
    const handleHskPick = (level) => {
      // Cumulative: selecting level N enables HSK 1 through N
      const next = [level >= 1, level >= 2, level >= 3];
      setHskLevels(next);
    };
    const handleHskBegin = (chosenLevels) => {
      const skills = selectStageSkills(ALL_VOCAB, {}, 1, chosenLevels);
      setStageSkills(skills);
      setIntroLines({ skills });
      setGameState('intro');
    };
    return (
      <div
        className="w-screen h-[100dvh] flex flex-col items-center justify-center select-none overflow-hidden"
        style={{
          background: 'radial-gradient(ellipse at 50% 20%, #1e1610 0%, #120e0a 60%, #0a0806 100%)',
          padding: 'env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px)',
        }}
      >
        {/* Header — compact in landscape */}
        <div className="text-center" style={{ marginBottom: isPortrait ? '24px' : '12px', animation: 'fadeInUp 0.8s ease-out' }}>
          {isPortrait && <p style={{ fontSize: '10px', color: '#6a5a4a', letterSpacing: '0.2em', textTransform: 'uppercase', marginBottom: '8px' }}>Preparing for</p>}
          <h1 style={{
            fontFamily: '"Noto Serif SC", "Ma Shan Zheng", serif',
            fontSize: isPortrait ? '24px' : '20px',
            color: '#c8a050',
            letterSpacing: '0.08em',
            textShadow: '0 2px 12px rgba(200,160,60,0.2)',
          }}>
            {isPortrait ? '词汇等级' : '词汇等级 — Select Your Target Level'}
          </h1>
          {isPortrait && <p style={{ fontSize: '11px', color: '#7a6a55', marginTop: '4px', letterSpacing: '0.05em' }}>Select the HSK level you're aiming for</p>}
          <div style={{ width: '60px', height: '1px', background: 'linear-gradient(90deg, transparent, #5a4a3a, transparent)', margin: isPortrait ? '12px auto 0' : '8px auto 0' }} />
        </div>

        {/* HSK Level Cards — single-select, cumulative */}
        <div className={`flex ${isPortrait ? 'flex-col' : 'flex-row'} gap-3 px-4`} style={{ maxWidth: isPortrait ? '320px' : '680px', width: '100%', animation: 'fadeInUp 0.8s ease-out 0.15s both' }}>
          {hskData.map((h, idx) => {
            const isSelected = selectedMax === h.level;
            const isIncluded = h.level <= selectedMax; // levels below selected are implicitly included
            return (
              <button
                key={h.level}
                onClick={() => handleHskPick(h.level)}
                className={`${isPortrait ? 'w-full' : 'flex-1'} rounded-lg transition-all duration-300 text-left relative overflow-hidden`}
                style={{
                  background: isSelected
                    ? `linear-gradient(160deg, ${h.bgColor} 0%, ${h.bgColor}dd 100%)`
                    : isIncluded
                      ? `linear-gradient(160deg, ${h.bgColor}88 0%, ${h.bgColor}44 100%)`
                      : 'linear-gradient(160deg, #1a1410 0%, #140f0b 100%)',
                  border: `1px solid ${isSelected ? h.borderColor : isIncluded ? h.borderColor + '66' : '#2a2018'}`,
                  padding: isPortrait ? '12px 16px' : '10px 14px',
                  boxShadow: isSelected ? `0 0 20px ${h.color}22, inset 0 1px 0 ${h.color}15` : 'none',
                  animationDelay: `${0.15 + idx * 0.1}s`,
                }}
              >
                <div className="flex items-center gap-3" style={{ marginBottom: isPortrait ? '4px' : '2px' }}>
                  <span style={{
                    fontFamily: '"Noto Serif SC", "Ma Shan Zheng", serif',
                    fontSize: isPortrait ? '24px' : '22px',
                    color: isIncluded ? h.color : '#3a3025',
                    transition: 'color 0.3s',
                    lineHeight: 1,
                  }}>{h.label}</span>
                  <div>
                    <span style={{ fontSize: isPortrait ? '13px' : '12px', fontWeight: 'bold', color: isIncluded ? '#e0d8c8' : '#5a4a3a', transition: 'color 0.3s', display: 'block', lineHeight: 1.2 }}>
                      HSK {h.level}
                    </span>
                    <span style={{ fontSize: '10px', color: isIncluded ? '#8a7a6a' : '#3a3025', transition: 'color 0.3s' }}>
                      {h.subtitle} · {h.totalWords} words
                    </span>
                  </div>
                </div>
                {isPortrait && (
                  <p style={{ fontSize: '10px', color: isIncluded ? '#7a6a5a' : '#2a2018', transition: 'color 0.3s' }}>
                    {h.desc}
                  </p>
                )}
                {/* Selected = radio dot, included = subtle check */}
                {isIncluded && (
                  <div style={{
                    position: 'absolute',
                    top: isPortrait ? '8px' : '6px',
                    right: '10px',
                    width: '18px',
                    height: '18px',
                    borderRadius: '50%',
                    background: isSelected ? h.color : h.color + '55',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '11px',
                    color: '#fff',
                    fontWeight: 'bold',
                    border: isSelected ? `2px solid ${h.borderColor}` : 'none',
                  }}>{isSelected ? '◉' : '✓'}</div>
                )}
              </button>
            );
          })}
        </div>

        {/* Bottom actions — auto-progression + BEGIN */}
        <div className={`flex ${isPortrait ? 'flex-col' : 'flex-row'} items-center gap-3`} style={{ marginTop: isPortrait ? '16px' : '10px', animation: 'fadeInUp 0.8s ease-out 0.5s both' }}>
          <button
            onClick={() => { setHskLevels(null); handleHskBegin(null); }}
            className="transition-all"
            style={{
              background: selectedMax === 0 ? 'linear-gradient(160deg, #2a1e14, #1e1510)' : 'transparent',
              border: selectedMax === 0 ? '1px solid #5a4a3a' : '1px solid transparent',
              borderRadius: '8px',
              padding: isPortrait ? '8px 20px' : '6px 16px',
              color: '#9a8a6a',
              fontSize: '11px',
              letterSpacing: '0.08em',
            }}
          >
            Auto-progression
            <span style={{ display: 'block', fontSize: '9px', color: '#5a4a3a', marginTop: '1px' }}>
              Unlock levels as you advance — recommended
            </span>
          </button>

          {selectedMax > 0 && (
            <button
              onClick={() => handleHskBegin(hskLevels)}
              className="rounded-lg font-bold tracking-wide transition-all"
              style={{
                background: 'linear-gradient(160deg, #a52422, #8a1e1c)',
                color: '#f5e6d0',
                fontSize: '13px',
                padding: isPortrait ? '10px 32px' : '8px 28px',
                border: '1px solid #c43432',
                boxShadow: '0 4px 20px rgba(165,36,34,0.3)',
                letterSpacing: '0.1em',
                animation: 'fadeInUp 0.5s ease-out',
              }}
            >
              BEGIN
            </button>
          )}
        </div>

        {/* Bottom hint */}
        <p style={{
          position: 'absolute',
          bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))',
          fontSize: '9px',
          color: '#3a3025',
          letterSpacing: '0.1em',
        }}>
          You can change this later in Settings
        </p>

        <style>{`
          @keyframes fadeInUp {
            from { opacity: 0; transform: translateY(12px); }
            to { opacity: 1; transform: translateY(0); }
          }
          @keyframes fadeIn {
            from { opacity: 0; }
            to { opacity: 1; }
          }
        `}</style>
      </div>
    );
  }

  // ============================================================
  // INTRO STORY SCREEN
  // ============================================================
  if (gameState === 'intro') {
    const storyPages = [
      [
        'The year is 1555.',
        '',
        'Along the coast of Ming Dynasty China, terror reigns. The Wōkòu \u2014 ruthless smuggler bands posing as Japanese pirates \u2014 have burned villages, plundered trade routes, and left the coastal provinces in ruins.',
        '',
        'The Emperor of Japan, shamed by these outlaws who sail under his flag, makes a fateful decision.',
      ],
      [
        'He summons his finest warrior: Kōkin (光刃), "The Luminous Blade."',
        '',
        '"Cross the sea. Learn the language of our neighbors. Only then can you tell friend from foe, and restore honor to both our nations."',
        '',
        'Armed with his katana and an iron will, Kōkin sets sail for China \u2014 where every character he masters becomes a weapon in the fight ahead.',
      ],
    ];
    return (
      <div
        className="w-screen h-[100dvh] flex flex-col items-center justify-center"
        style={{
          background: '#000',
          padding: 'env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px)',
        }}
      >
        <IntroStoryScreen
          pages={storyPages}
          onDone={() => {
            if (introLines?.skills) setStageSkills(introLines.skills);
            setIntroLines(null);
            setGameState('skillSelect');
          }}
        />
      </div>
    );
  }

  if (gameState === 'skillSelect') {
    const allFlipped = flippedCards.slice(0, stageSkills.length).every(Boolean);
    const handleFlip = (i) => {
      if (!flippedCards[i]) {
        const next = [...flippedCards];
        next[i] = true;
        setFlippedCards(next);
      }
    };
    return (
      <div className="w-screen h-[100dvh] flex flex-col items-center justify-center select-none overflow-hidden"
        style={{
          background: 'radial-gradient(ellipse at 50% 30%, #1a2744 0%, #0f172a 50%, #0a0e1a 100%)',
          padding: 'env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px)',
        }}>
        {/* Header */}
        <div className="text-center mb-4" style={{ animation: 'fadeInUp 0.8s ease-out' }}>
          <h1 className="text-xl md:text-2xl font-bold text-amber-400/90 mb-1" style={{ fontFamily: '"Noto Serif SC", serif', letterSpacing: '0.05em' }}>
            {isEndless ? '∞ 無盡模式' : `第 ${stageNum} 關`}
          </h1>
          <span className="text-[10px] md:text-xs px-3 py-0.5 bg-amber-900/40 text-amber-300/80 rounded-full font-medium border border-amber-700/30">
            {isEndless ? 'Review' : (() => { const e = getEnabledHskLevels(stageNum, hskLevels); return e.size === 3 ? 'HSK 1-3' : `HSK ${[...e].sort().join('+')}`; })()}
          </span>
        </div>

        {/* Instruction */}
        <p className="text-stone-500 text-[11px] md:text-xs mb-4 tracking-wide" style={{ animation: 'fadeInUp 1s ease-out 0.2s both' }}>
          {allFlipped ? 'Ready for battle' : 'Tap each card to study your skills'}
        </p>

        {/* Skill cards — 3D flip */}
        <div className="flex flex-row flex-wrap items-center justify-center gap-3 md:gap-4 px-3 mb-6">
          {stageSkills.map((skill, i) => {
            const isFlipped = flippedCards[i];
            const cardW = isMobile ? 100 : 130;
            const cardH = isMobile ? 140 : 170;
            return (
              <div
                key={i}
                onClick={() => handleFlip(i)}
                style={{
                  width: `${cardW}px`, height: `${cardH}px`,
                  perspective: '600px',
                  cursor: isFlipped ? 'default' : 'pointer',
                  animation: `fadeInUp 0.6s ease-out ${0.15 * i + 0.3}s both`,
                }}
              >
                <div style={{
                  width: '100%', height: '100%',
                  position: 'relative',
                  transformStyle: 'preserve-3d',
                  transition: 'transform 0.6s cubic-bezier(0.4, 0, 0.2, 1)',
                  transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
                }}>
                  {/* FRONT — hanzi only */}
                  <div style={{
                    position: 'absolute', inset: 0,
                    backfaceVisibility: 'hidden',
                    WebkitBackfaceVisibility: 'hidden',
                    background: 'linear-gradient(145deg, #1e293b 0%, #0f172a 100%)',
                    border: `2px solid ${skill.element.color}55`,
                    borderRadius: '12px',
                    display: 'flex', flexDirection: 'column',
                    alignItems: 'center', justifyContent: 'center',
                    boxShadow: `0 4px 24px ${skill.element.color}22, inset 0 1px 0 rgba(255,255,255,0.05)`,
                  }}>
                    {/* Element badge */}
                    <div style={{
                      position: 'absolute', top: '8px', left: '8px',
                      width: '22px', height: '22px', borderRadius: '50%',
                      background: `${skill.element.color}cc`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '12px', color: 'white',
                      fontFamily: '"Noto Serif SC", serif',
                      boxShadow: `0 2px 6px ${skill.element.color}44`,
                    }}>
                      {skill.element.name}
                    </div>
                    {/* Key number */}
                    <div style={{
                      position: 'absolute', top: '8px', right: '8px',
                      fontSize: '11px', color: 'rgba(255,255,255,0.25)',
                      fontWeight: 'bold',
                    }}>
                      {skill.key}
                    </div>
                    {/* Hanzi — large, central, mysterious */}
                    {(() => {
                      const len = skill.vocab.hanzi.length;
                      const base = isMobile ? 36 : 44;
                      const fs = len <= 1 ? base : len === 2 ? base * 0.85 : len === 3 ? base * 0.6 : base * 0.48;
                      return (
                        <div style={{
                          fontSize: `${fs}px`,
                          fontFamily: '"Noto Serif SC", serif',
                          color: '#e2e8f0',
                          textShadow: `0 0 20px ${skill.element.color}44`,
                          lineHeight: 1.2,
                          letterSpacing: len >= 3 ? '0.05em' : '0',
                          textAlign: 'center',
                        }}>
                          {skill.vocab.hanzi}
                        </div>
                      );
                    })()}
                    {/* Subtle tap hint */}
                    <div style={{
                      position: 'absolute', bottom: '10px',
                      fontSize: '9px', color: 'rgba(255,255,255,0.2)',
                      letterSpacing: '0.1em',
                    }}>
                      TAP
                    </div>
                  </div>

                  {/* BACK — full info revealed */}
                  <div style={{
                    position: 'absolute', inset: 0,
                    backfaceVisibility: 'hidden',
                    WebkitBackfaceVisibility: 'hidden',
                    transform: 'rotateY(180deg)',
                    background: `linear-gradient(145deg, #f8f6f0 0%, #ede8dc 100%)`,
                    border: `2px solid ${skill.element.color}`,
                    borderRadius: '12px',
                    display: 'flex', flexDirection: 'column',
                    alignItems: 'center', justifyContent: 'center',
                    padding: '8px 6px',
                    boxShadow: `0 4px 24px ${skill.element.color}33, inset 0 1px 0 rgba(255,255,255,0.8)`,
                  }}>
                    {/* Element badge */}
                    <div style={{
                      position: 'absolute', top: '8px', left: '8px',
                      width: '22px', height: '22px', borderRadius: '50%',
                      background: skill.element.color,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '12px', color: 'white',
                      fontFamily: '"Noto Serif SC", serif',
                      boxShadow: `0 2px 6px ${skill.element.color}66`,
                    }}>
                      {skill.element.name}
                    </div>
                    {/* Key number */}
                    <div style={{
                      position: 'absolute', top: '8px', right: '8px',
                      fontSize: '11px', fontWeight: 'bold',
                      color: skill.element.color,
                    }}>
                      {skill.key}
                    </div>
                    {/* Hanzi */}
                    {(() => {
                      const len = skill.vocab.hanzi.length;
                      const base = isMobile ? 28 : 34;
                      const fs = len <= 1 ? base : len === 2 ? base * 0.85 : len === 3 ? base * 0.6 : base * 0.48;
                      return (
                        <div style={{
                          fontSize: `${fs}px`,
                          fontFamily: '"Noto Serif SC", serif',
                          color: '#1e293b',
                          lineHeight: 1.2,
                          letterSpacing: len >= 3 ? '0.05em' : '0',
                          textAlign: 'center',
                        }}>
                          {skill.vocab.hanzi}
                        </div>
                      );
                    })()}
                    {/* Pinyin */}
                    <div style={{
                      fontSize: isMobile ? '13px' : '15px',
                      fontWeight: 'bold', color: skill.element.color,
                      marginTop: '4px',
                    }}>
                      {skill.vocab.pinyin}
                    </div>
                    {/* English */}
                    <div style={{
                      fontSize: isMobile ? '10px' : '11px',
                      color: '#64748b', marginTop: '2px',
                    }}>
                      {skill.vocab.english}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Begin button — only active when all flipped */}
        <div className="flex flex-col items-center gap-2" style={{ animation: 'fadeInUp 0.6s ease-out 0.9s both' }}>
          <button
            onClick={() => {
              if (!allFlipped) return;
              if (!musicEngine.initialized) musicEngine.init();
              if (!isEndless) saveGame(stageNum, srsMap);
              initState(stageSkills);
              setGameState('playing');
              setTimeout(() => canvasRef.current?.focus(), 100);
            }}
            style={{
              padding: '12px 44px',
              background: allFlipped ? 'linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)' : '#374151',
              color: allFlipped ? 'white' : '#6b7280',
              fontSize: '17px', fontWeight: 'bold',
              borderRadius: '10px', border: 'none',
              cursor: allFlipped ? 'pointer' : 'not-allowed',
              boxShadow: allFlipped ? '0 4px 20px rgba(220,38,38,0.5)' : 'none',
              transition: 'all 0.4s ease',
              fontFamily: '"Noto Serif SC", serif',
              letterSpacing: '0.05em',
            }}
          >
            {allFlipped ? 'Start' : `Study ${flippedCards.filter(Boolean).length}/${stageSkills.length}`}
          </button>
        </div>
      </div>
    );
  }

  // ============================================================
  // MENU SCREEN
  // ============================================================
  if (gameState === 'menu') {
    const savedGame = loadGame();
    const studiedCount = savedGame ? Object.keys(savedGame.srsMap).filter(k => savedGame.srsMap[k]?.lastSeen > 0).length : 0;
    const studiedWords = Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0).length;
    const canEndless = studiedWords >= 50;

    // Menu action with auto-fullscreen
    const menuAction = (fn) => () => { tryFullscreen(); fn(); };

    return (
      <div className="w-screen h-[100dvh] relative flex items-center justify-center overflow-hidden"
        style={{ background: '#2c1810', padding: 'env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px)' }}
        onClick={tryFullscreen}>

        {/* Layered background — warm rice paper with ink wash atmosphere */}
        <div className="absolute inset-0 pointer-events-none">
          {/* Base warm gradient */}
          <div className="absolute inset-0" style={{ background: 'linear-gradient(135deg, #3d2418 0%, #2a1a12 35%, #1f1510 65%, #2d1c14 100%)' }} />
          {/* Vermilion accent wash — top right */}
          <div className="absolute" style={{ width: '70%', height: '80%', top: '-15%', right: '-10%', background: 'radial-gradient(ellipse, rgba(180,50,30,0.12) 0%, transparent 65%)', transform: 'rotate(-15deg)' }} />
          {/* Gold accent wash — bottom left */}
          <div className="absolute" style={{ width: '50%', height: '60%', bottom: '-10%', left: '-5%', background: 'radial-gradient(ellipse, rgba(200,160,50,0.08) 0%, transparent 60%)' }} />
          {/* Subtle paper texture noise (CSS pattern) */}
          <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: 'url("data:image/svg+xml,%3Csvg viewBox=\'0 0 256 256\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cfilter id=\'n\'%3E%3CfeTurbulence type=\'fractalNoise\' baseFrequency=\'0.9\' numOctaves=\'4\' stitchTiles=\'stitch\'/%3E%3C/filter%3E%3Crect width=\'100%25\' height=\'100%25\' filter=\'url(%23n)\' opacity=\'1\'/%3E%3C/svg%3E")' }} />
          {/* Vertical ink stroke decorations */}
          <div className="absolute opacity-[0.04]" style={{ width: '2px', height: '40%', top: '30%', left: '8%', background: 'linear-gradient(to bottom, transparent, #c8a050, transparent)' }} />
          <div className="absolute opacity-[0.03]" style={{ width: '1px', height: '50%', top: '20%', right: '12%', background: 'linear-gradient(to bottom, transparent, #a06030, transparent)' }} />
          {/* Circular seal/chop watermark */}
          <div className="absolute opacity-[0.025]" style={{ width: '180px', height: '180px', bottom: '10%', right: '8%', border: '3px solid #b03020', borderRadius: '50%' }} />
        </div>

        {/* Top-right utility buttons — settings, news, feedback */}
        <div className="absolute z-20 flex flex-col items-center gap-2" style={{ top: 'calc(12px + env(safe-area-inset-top, 0px))', right: 'calc(12px + env(safe-area-inset-right, 0px))' }}>
          <button
            onClick={() => setShowSettings(true)}
            className="w-9 h-9 flex items-center justify-center rounded-full"
            style={{ background: 'rgba(0,0,0,0.25)', border: 'none', padding: 0, fontSize: '16px', lineHeight: 1 }}
          >
            ☀
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); setShowNews(true); }}
            className="w-9 h-9 flex items-center justify-center rounded-full"
            style={{ background: 'rgba(0,0,0,0.25)', border: 'none', padding: 0, fontSize: '15px', lineHeight: 1 }}
            title="What's New"
          >
            📰
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); setShowFeedback(true); setFeedbackText(''); setFeedbackSent(false); }}
            className="w-9 h-9 flex items-center justify-center rounded-full"
            style={{ background: 'rgba(0,0,0,0.25)', border: 'none', padding: 0, fontSize: '15px', lineHeight: 1 }}
            title="Send Feedback"
          >
            💬
          </button>
        </div>

        {/* User indicator — top left */}
        {user ? (
          <div className="absolute flex items-center gap-2 z-10" style={{ top: 'calc(12px + env(safe-area-inset-top, 0px))', left: 'calc(12px + env(safe-area-inset-left, 0px))' }}>
            {user.photoURL && <img src={user.photoURL} alt="" className="w-5 h-5 rounded-full" referrerPolicy="no-referrer" />}
            <span className="text-[10px]" style={{ color: '#8a7560' }}>{user.displayName?.split(' ')[0]}</span>
            <button onClick={() => { signOutUser(); setIsGuest(false); }} className="text-[10px] hover:opacity-80" style={{ color: '#6a5540', padding: 0, border: 'none', background: 'transparent', borderRadius: 0, fontSize: '10px' }}>Sign out</button>
          </div>
        ) : isGuest ? (
          <div className="absolute flex items-center gap-2 z-10" style={{ top: 'calc(12px + env(safe-area-inset-top, 0px))', left: 'calc(12px + env(safe-area-inset-left, 0px))' }}>
            <span className="text-[10px]" style={{ color: '#6a5540' }}>Guest</span>
            <button onClick={() => { setIsGuest(false); signInWithGoogle().then(() => setIsGuest(false)).catch(e => console.warn('Sign-in failed:', e)); }} className="text-[10px] hover:opacity-80" style={{ color: '#c8a050', padding: 0, border: 'none', background: 'transparent', borderRadius: 0, fontSize: '10px' }}>Sign in</button>
          </div>
        ) : null}

        {/* ====== MAIN CONTENT: Left buttons + Right title ====== */}
        <div className={`relative z-10 flex items-center justify-center w-full max-w-[700px] px-4 ${isPortrait ? 'flex-col-reverse gap-8 pt-6' : 'flex-row gap-8'}`}>

          {/* LEFT SIDE — Navigation */}
          <div className={`flex flex-col shrink-0 ${isPortrait ? 'gap-2 w-full max-w-[300px]' : 'gap-1.5 w-48'}`}>
            {/* New Game — primary when no save, hidden here when save exists */}
            {!savedGame && (
              <button
                onClick={menuAction(() => {
                  setIsEndless(false);
                  clearSave();
                  setSrsMap({});
                  setStageNum(1);
                  setHskLevels(null);
                  masterUsedThisGame.current = false;
                  setGameState('hskSelect');
                })}
                className={`w-full ${isPortrait ? 'py-2' : 'py-1.5'} text-xs font-bold rounded transition-all text-left px-4`}
                style={{ background: '#a52422', color: '#f5e6d0', borderLeft: '3px solid #d4442e' }}
              >
                ▶ New Game
              </button>
            )}

            {/* Continue — vermilion red, primary (only when save exists) */}
            {savedGame && (
              <button
                onClick={menuAction(() => {
                  setIsEndless(false);
                  setSrsMap(savedGame.srsMap);
                  setStageNum(savedGame.stageNum);
                  if (savedGame.hskLevels) setHskLevels(savedGame.hskLevels);
                  masterUsedThisGame.current = false;
                  const skills = selectStageSkills(ALL_VOCAB, savedGame.srsMap, savedGame.stageNum, savedGame.hskLevels);
                  setStageSkills(skills);
                  setGameState('skillSelect');
                })}
                className={`w-full ${isPortrait ? 'py-2' : 'py-1.5'} text-xs font-bold rounded transition-all text-left px-4`}
                style={{ background: '#a52422', color: '#f5e6d0', borderLeft: '3px solid #d4442e' }}
              >
                <span className="block">▶ Continue</span>
                <span className="block text-[9px] font-normal" style={{ color: '#d4a080' }}>
                  Stage {savedGame.stageNum} • {studiedCount} words • HSK {getMaxHsk(savedGame.stageNum)}
                </span>
              </button>
            )}

            {/* Endless — dark plum */}
            <button
              onClick={menuAction(() => {
                if (!canEndless) return;
                setIsEndless(true);
                masterUsedThisGame.current = false;
                const skills = selectStageSkills(ALL_VOCAB, srsMap, stageNum, hskLevels);
                setStageSkills(skills);
                setGameState('skillSelect');
              })}
              disabled={!canEndless}
              className={`w-full ${isPortrait ? 'py-2' : 'py-1.5'} text-xs font-bold rounded transition-all text-left px-4`}
              style={{
                background: canEndless ? '#4a1942' : '#2a1a12',
                color: canEndless ? '#e0c0e0' : '#5a4a3a',
                borderLeft: canEndless ? '3px solid #8a3080' : '3px solid #3a2a1a',
                cursor: canEndless ? 'pointer' : 'not-allowed',
                opacity: canEndless ? 1 : 0.5,
              }}
            >
              ∞ Endless Mode
              {!canEndless && <span className="block text-[9px] font-normal" style={{ color: '#5a4a3a' }}>Study 50+ words to unlock ({studiedWords}/50)</span>}
            </button>

            {/* Vocabulary + Stats — side by side in landscape */}
            <div className={isPortrait ? 'flex flex-col gap-2' : 'flex gap-1.5'}>
              <button
                onClick={menuAction(() => setGameState('vocabulary'))}
                className={`${isPortrait ? 'w-full text-left' : 'flex-1 text-center'} ${isPortrait ? 'py-2' : 'py-1.5'} text-xs font-bold rounded transition-all px-4`}
                style={{ background: '#1a3a2a', color: '#a0d0b0', borderLeft: '3px solid #308050' }}
              >
                {isPortrait ? '📖 ' : ''}Vocabulary
              </button>
              <button
                onClick={menuAction(() => setGameState('stats'))}
                className={`${isPortrait ? 'w-full text-left' : 'flex-1 text-center'} ${isPortrait ? 'py-2' : 'py-1.5'} text-xs font-bold rounded transition-all px-4`}
                style={{ background: '#1a2a3a', color: '#a0b8d0', borderLeft: '3px solid #4070a0' }}
              >
                {isPortrait ? '📊 ' : ''}Stats
              </button>
            </div>

            {/* Divider */}
            <div style={{ height: '1px', background: 'linear-gradient(90deg, transparent, #5a4030, transparent)', margin: '0' }} />

            {/* Support the Developer — golden highlight */}
            <button
              onClick={() => window.open('https://ko-fi.com/alvarogarcia3724', '_blank', 'noopener')}
              className={`w-full ${isPortrait ? 'py-2' : 'py-1.5'} text-[11px] font-bold rounded transition-all text-center`}
              style={{ background: 'rgba(200,160,80,0.15)', color: '#e8c868', border: '1px solid rgba(200,160,80,0.4)' }}
            >
              Support the Developer
            </button>

            {/* How to Play + New Game — secondary row */}
            <div className={isPortrait ? 'flex flex-col gap-2' : 'flex gap-1.5'}>
              <button
                onClick={() => setHowToPlayStep(0)}
                className={`${isPortrait ? 'w-full' : 'flex-1'} ${isPortrait ? 'py-2' : 'py-1'} text-[11px] rounded transition-all text-left px-3`}
                style={{ background: 'transparent', color: '#8a7a6a', border: '1px solid #3a3025', borderLeft: '3px solid #3a3025' }}
              >
                How to Play
              </button>
              {savedGame && (
                <button
                  onClick={menuAction(() => setShowNewGameConfirm(true))}
                  className={`${isPortrait ? 'w-full' : 'flex-1'} ${isPortrait ? 'py-2' : 'py-1'} text-[11px] rounded transition-all text-left px-3`}
                  style={{ background: 'transparent', color: '#7a6a5a', border: '1px solid #3a3025', borderLeft: '3px solid #3a3025' }}
                >
                  New Game
                </button>
              )}
            </div>

          </div>

          {/* RIGHT SIDE — Title & branding */}
          <div className="flex flex-col items-center text-center flex-1">
            {/* Chinese title — calligraphy font (hidden until font loaded to prevent FOUT) */}
            {fontReady && <h1 style={{
              fontFamily: '"Ma Shan Zheng", cursive',
              fontSize: isPortrait ? '52px' : '72px',
              lineHeight: 1,
              color: '#e8c868',
              textShadow: '0 2px 20px rgba(200,160,60,0.3), 0 0 60px rgba(200,160,60,0.1)',
              letterSpacing: '0.05em',
              marginBottom: '6px',
            }}>
              汉字侠
            </h1>}

            {/* English subtitle — elegant serif */}
            <p style={{
              fontFamily: '"Cinzel", serif',
              fontSize: isPortrait ? '13px' : '15px',
              letterSpacing: '0.3em',
              color: '#a08050',
              textTransform: 'uppercase',
              marginBottom: isPortrait ? '8px' : '12px',
            }}>
              Hanzi Samurai
            </p>

            {/* Decorative line */}
            <div style={{ width: '80px', height: '1px', background: 'linear-gradient(90deg, transparent, #8a6a40, transparent)', marginBottom: isPortrait ? '10px' : '12px' }} />

            {/* Tagline */}
            <p style={{ fontSize: '11px', color: '#7a6a55', letterSpacing: '0.08em' }}>
              Learn Chinese through combat
            </p>
            <p style={{ fontSize: '10px', color: '#5a4a3a', marginTop: '4px' }}>
              HSK 1–3 • {ALL_VOCAB.length} Words
            </p>
          </div>
        </div>

        {/* Bottom attribution */}
        <div className="absolute w-full text-center z-10" style={{ bottom: 'calc(8px + env(safe-area-inset-bottom, 0px))' }}>
          <p style={{ fontSize: '8px', color: '#4a3a2a', letterSpacing: '0.1em' }}>Accidental Learning • v0.7.1</p>
        </div>

        {/* New Game confirmation modal */}
        {showNewGameConfirm && (
          <div className="absolute inset-0 flex items-center justify-center z-50" style={{ background: 'rgba(20,12,8,0.85)', backdropFilter: 'blur(4px)' }}>
            <div className="rounded-lg p-5 max-w-xs text-center" style={{ background: '#2a1c14', border: '1px solid #4a3a2a' }}>
              <h3 className="text-sm font-bold mb-2" style={{ color: '#d4442e' }}>Start New Game?</h3>
              <p className="text-xs mb-4" style={{ color: '#8a7a6a' }}>
                This will erase all progress ({studiedCount} words, stage {savedGame.stageNum}).
              </p>
              <div className="flex gap-3 justify-center">
                <button
                  onClick={() => setShowNewGameConfirm(false)}
                  className="px-4 py-2 rounded text-xs font-bold" style={{ background: '#3a2a1a', color: '#8a7a6a' }}
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    setShowNewGameConfirm(false);
                    setIsEndless(false);
                    clearSave();
                    setSrsMap({});
                    setStageNum(1);
                    setHskLevels(null);
                    masterUsedThisGame.current = false;
                    setGameState('hskSelect');
                  }}
                  className="px-4 py-2 rounded text-xs font-bold" style={{ background: '#a52422', color: '#f5e6d0' }}
                >
                  Erase & Start
                </button>
              </div>
            </div>
          </div>
        )}

        {/* How to Play overlay */}
        {howToPlayStep !== null && (() => {
          const slides = [
            { icon: '⚔️', title: 'Move & Jump', body: 'Swipe or use arrow keys to move your samurai. Jump over gaps and dodge enemies as you explore each stage — every stage introduces new vocabulary.' },
            { icon: '📜', title: 'Collect Scrolls', body: 'Pick up glowing scrolls scattered across each stage. Each one teaches a new hanzi character with its pinyin and meaning — building your vocabulary word by word.' },
            { icon: '🔥', title: 'Study & Attack', body: 'Before each stage, study your skill cards — each one is a word you\'ve learned. In combat, tap a skill to attack, or hold it down to charge a more powerful strike with a bigger blast radius.' },
            { icon: '🛡️', title: 'Break Shields', body: 'From stage 2, enemies carry shields with Chinese characters. Tap the matching skill to break through, or hold the 🎤 button and say the word aloud in Chinese — speaking the character shatters the shield instantly!' },
            { icon: '💬', title: 'Battle Cries', body: 'From stage 3, enemies shout Chinese phrases mid-combat. Read the phrase carefully, then defeat them — the last phrase they shouted is saved to your collection. Let them speak, study the sentence, then strike!' },
            { icon: '📖', title: 'Vocabulary', body: 'Browse every word and phrase you\'ve collected. Tap any word to see example sentences with pinyin, listen to pronunciation, and track your mastery level. Switch to the Battle Cries tab to review collected phrases.' },
            { icon: '♾️', title: 'Endless Mode', body: 'Once you\'ve studied 50+ words, unlock Endless Mode — pure combat with no new scrolls. Survive waves of shielded enemies to reinforce your vocabulary through intense, fast-paced review.' },
            { icon: '🧠', title: 'Spaced Repetition', body: 'After each stage, rate how well you remembered each word. The game uses spaced repetition to prioritize words you find harder — so you review what you need most, right when you need it.' },
          ];
          const step = Math.min(howToPlayStep, slides.length - 1);
          const s = slides[step];
          const isLast = step === slides.length - 1;
          return (
            <div className="absolute inset-0 flex items-center justify-center z-50" style={{ background: 'rgba(20,12,8,0.85)', backdropFilter: 'blur(6px)' }} onClick={() => isLast ? setHowToPlayStep(null) : setHowToPlayStep(step + 1)}>
              <div className="flex flex-col items-center text-center px-6 max-w-xs" onClick={e => e.stopPropagation()}>
                {/* Progress dots */}
                <div className="flex gap-1.5 mb-6">
                  {slides.map((_, i) => (
                    <div key={i} className="rounded-full transition-all" style={{ width: i === step ? '16px' : '6px', height: '6px', background: i === step ? '#c8a050' : i < step ? '#8a7050' : '#3a3025' }} />
                  ))}
                </div>
                {/* Icon */}
                <div className="text-4xl mb-3" style={{ animation: 'fadeIn 0.3s ease-out' }}>{s.icon}</div>
                {/* Title */}
                <h3 className="text-lg font-bold mb-2 tracking-wide" style={{ color: '#e8c868', fontFamily: 'Cinzel, serif', animation: 'fadeIn 0.3s ease-out' }}>{s.title}</h3>
                {/* Body */}
                <p className="text-xs leading-relaxed mb-8" style={{ color: '#b0a080', animation: 'fadeIn 0.3s ease-out 0.1s both' }}>{s.body}</p>
                {/* Navigation */}
                <div className="flex items-center gap-3">
                  {step > 0 && (
                    <button onClick={(e) => { e.stopPropagation(); setHowToPlayStep(step - 1); }} className="px-3 py-1.5 rounded text-[11px]" style={{ background: '#3a2a1a', color: '#8a7a6a', border: '1px solid #4a3a2a' }}>
                      ← Back
                    </button>
                  )}
                  <button onClick={(e) => { e.stopPropagation(); isLast ? setHowToPlayStep(null) : setHowToPlayStep(step + 1); }} className="px-5 py-1.5 rounded text-xs font-bold" style={{ background: isLast ? '#8a7050' : '#c8a050', color: '#1a1208' }}>
                    {isLast ? 'Got it!' : 'Next →'}
                  </button>
                </div>
                {/* Skip */}
                {!isLast && (
                  <button onClick={(e) => { e.stopPropagation(); setHowToPlayStep(null); }} className="mt-4 text-[10px]" style={{ color: '#5a4a3a', background: 'none', border: 'none', padding: 0 }}>
                    Skip
                  </button>
                )}
              </div>
            </div>
          );
        })()}

        {/* Settings modal */}
        {showSettings && (
          <div className="absolute inset-0 flex items-center justify-center z-50" style={{ background: 'rgba(20,12,8,0.75)', backdropFilter: 'blur(4px)' }} onClick={() => setShowSettings(false)}>
            <div className="rounded-xl p-4 w-72 max-w-[90vw] max-h-[85dvh] overflow-y-auto" style={{ background: 'linear-gradient(160deg, #2a1c14 0%, #1e140e 100%)', border: '1px solid #4a3a2a', boxShadow: '0 8px 32px rgba(0,0,0,0.5), inset 0 1px 0 rgba(200,160,80,0.08)' }} onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold tracking-wide" style={{ color: '#c8a050', fontFamily: 'Cinzel, serif' }}>Settings</h3>
                <button onClick={() => setShowSettings(false)} className="text-sm" style={{ color: '#7a6a52', padding: 0, background: 'none', border: 'none' }}>✕</button>
              </div>

              {/* Volume — separate Music and Sound controls */}
              <div className="mb-3 space-y-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[10px] font-bold" style={{ color: '#9a8a6a' }}>Audio</label>
                  <button
                    onClick={() => { if (!musicEngine.initialized) musicEngine.init(); setMusicMuted(m => !m); }}
                    className="text-sm" style={{ background: 'none', border: 'none', padding: 0, lineHeight: 1 }}
                  >{musicMuted ? '🔇' : '🔊'}</button>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] w-11 shrink-0" style={{ color: '#d4c4a0' }}>Music</span>
                  <input
                    type="range" min="0" max="100" value={Math.round(musicVolume * 100)}
                    onChange={e => { if (!musicEngine.initialized) musicEngine.init(); setMusicVolume(e.target.value / 100); }}
                    className="flex-1 h-1.5 cursor-pointer" style={{ accentColor: '#c8a050' }}
                  />
                  <span className="text-[10px] w-7 text-right tabular-nums" style={{ color: '#7a6a52' }}>{Math.round(musicVolume * 100)}%</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] w-11 shrink-0" style={{ color: '#d4c4a0' }}>Effects</span>
                  <input
                    type="range" min="0" max="100" value={Math.round(sfxVolume * 100)}
                    onChange={e => { if (!musicEngine.initialized) musicEngine.init(); setSfxVolume(e.target.value / 100); }}
                    className="flex-1 h-1.5 cursor-pointer" style={{ accentColor: '#c8a050' }}
                  />
                  <span className="text-[10px] w-7 text-right tabular-nums" style={{ color: '#7a6a52' }}>{Math.round(sfxVolume * 100)}%</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] w-11 shrink-0" style={{ color: '#d4c4a0' }}>Voice</span>
                  <input
                    type="range" min="0" max="100" value={Math.round(voiceVolume * 100)}
                    onChange={e => setVoiceVolume(e.target.value / 100)}
                    className="flex-1 h-1.5 cursor-pointer" style={{ accentColor: '#c8a050' }}
                  />
                  <span className="text-[10px] w-7 text-right tabular-nums" style={{ color: '#7a6a52' }}>{Math.round(voiceVolume * 100)}%</span>
                </div>
              </div>

              {/* Toggles */}
              <div className="space-y-2">
                {/* Screen Shake */}
                <div className="flex items-center justify-between">
                  <span className="text-xs" style={{ color: '#d4c4a0' }}>Screen Shake</span>
                  <button
                    onClick={() => setScreenShakeEnabled(v => !v)}
                    className="w-10 h-5 rounded-full relative transition-colors"
                    style={{ background: screenShakeEnabled ? '#5a7a3a' : '#1a120c', padding: 0 }}
                  >
                    <div className="w-4 h-4 rounded-full absolute top-0.5 transition-all" style={{ background: '#f0e6d0', left: screenShakeEnabled ? '22px' : '2px' }} />
                  </button>
                </div>

                {/* Slow-Mo */}
                <div className="flex items-center justify-between">
                  <span className="text-xs" style={{ color: '#d4c4a0' }}>Slow Motion</span>
                  <button
                    onClick={() => setSlowMoEnabled(v => !v)}
                    className="w-10 h-5 rounded-full relative transition-colors"
                    style={{ background: slowMoEnabled ? '#5a7a3a' : '#1a120c', padding: 0 }}
                  >
                    <div className="w-4 h-4 rounded-full absolute top-0.5 transition-all" style={{ background: '#f0e6d0', left: slowMoEnabled ? '22px' : '2px' }} />
                  </button>
                </div>

                {/* Fullscreen */}
                <div className="flex items-center justify-between">
                  <span className="text-xs" style={{ color: '#d4c4a0' }}>Fullscreen</span>
                  <button
                    onClick={() => {
                      const el = document.documentElement;
                      if (!document.fullscreenElement) {
                        (el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen)?.call(el);
                      } else {
                        (document.exitFullscreen || document.webkitExitFullscreen || document.msExitFullscreen)?.call(document);
                      }
                    }}
                    className="w-10 h-5 rounded-full relative transition-colors"
                    style={{ background: typeof document !== 'undefined' && document.fullscreenElement ? '#5a7a3a' : '#1a120c', padding: 0 }}
                  >
                    <div className="w-4 h-4 rounded-full absolute top-0.5 transition-all" style={{ background: '#f0e6d0', left: typeof document !== 'undefined' && document.fullscreenElement ? '22px' : '2px' }} />
                  </button>
                </div>
              </div>

              {/* HSK Vocabulary Levels — cumulative: selecting N enables 1..N */}
              <div className="mt-3 pt-2" style={{ borderTop: '1px solid #3a2a1a' }}>
                <label className="text-[10px] font-bold block mb-1.5" style={{ color: '#9a8a6a' }}>Target Level</label>
                <div className="flex items-center gap-1.5 mb-1.5">
                  {[1, 2, 3].map(level => {
                    const isAuto = !hskLevels;
                    const autoMax = getMaxHsk(stageNum);
                    const currentMax = isAuto ? autoMax : (hskLevels[2] ? 3 : hskLevels[1] ? 2 : 1);
                    const isOn = isAuto ? level <= autoMax : level <= currentMax;
                    const isTarget = !isAuto && level === currentMax;
                    return (
                      <button
                        key={level}
                        onClick={() => {
                          // Cumulative: selecting level N enables HSK 1 through N
                          const next = [level >= 1, level >= 2, level >= 3];
                          setHskLevels(next);
                          saveGame(stageNum, srsMap, undefined, next);
                        }}
                        className="flex-1 py-1.5 rounded text-[11px] font-bold transition-all"
                        style={{
                          background: isOn ? (level === 1 ? '#2d5a1e' : level === 2 ? '#1e4a5a' : '#5a1e4a') : '#1a120c',
                          color: isOn ? '#e0f0d0' : '#5a4a3a',
                          border: `1px solid ${isTarget ? '#f0e6d0' : isOn ? (level === 1 ? '#4a8a2e' : level === 2 ? '#2e6a8a' : '#8a2e6a') : '#2a1a12'}`,
                          padding: 0,
                        }}
                      >
                        HSK {level}
                      </button>
                    );
                  })}
                </div>
                {hskLevels && (
                  <button
                    onClick={() => { setHskLevels(null); saveGame(stageNum, srsMap, undefined, null); }}
                    className="text-[9px] w-full text-center"
                    style={{ color: '#7a6a52', padding: '2px 0', background: 'none', border: 'none' }}
                  >
                    Reset to auto-progression
                  </button>
                )}
                {!hskLevels && (
                  <p className="text-[9px] text-center" style={{ color: '#5a4a3a' }}>
                    Auto: unlocks levels as you progress
                  </p>
                )}
              </div>

              {/* Account */}
              <div className="mt-3 pt-2" style={{ borderTop: '1px solid #3a2a1a' }}>
                <label className="text-[10px] font-bold block mb-1" style={{ color: '#9a8a6a' }}>Account</label>
                {user ? (
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {user.photoURL && <img src={user.photoURL} alt="" className="w-5 h-5 rounded-full" referrerPolicy="no-referrer" />}
                      <span className="text-xs" style={{ color: '#d4c4a0' }}>{user.displayName?.split(' ')[0]}</span>
                    </div>
                    <button onClick={() => { signOutUser(); setIsGuest(false); }} className="text-[10px]" style={{ color: '#7a6a52', padding: 0, background: 'none', border: 'none' }}>Sign out</button>
                  </div>
                ) : isGuest ? (
                  <div className="flex items-center justify-between">
                    <span className="text-xs" style={{ color: '#7a6a52' }}>Playing as Guest</span>
                    <button onClick={() => { setShowSettings(false); setIsGuest(false); signInWithGoogle().then(() => setIsGuest(false)).catch(e => console.warn('Sign-in failed:', e)); }} className="text-[10px]" style={{ color: '#c8a050', padding: 0, background: 'none', border: 'none' }}>Sign in with Google</button>
                  </div>
                ) : (
                  <span className="text-xs" style={{ color: '#6a5a42' }}>Not signed in</span>
                )}
              </div>

              {/* Data & Privacy */}
              <div className="mt-3 pt-2" style={{ borderTop: '1px solid #3a2a1a' }}>
                <label className="text-[10px] font-bold block mb-1.5" style={{ color: '#9a8a6a' }}>Data &amp; Privacy</label>
                <div className="flex items-center justify-between">
                  <a href="/privacy-policy.html" target="_blank" rel="noopener" className="text-[10px]" style={{ color: '#7a6a52', textDecoration: 'underline' }}>Privacy Policy</a>
                  {user && (
                    <button
                      onClick={() => {
                        if (window.confirm('This will permanently delete your account and all saved progress. This cannot be undone. Continue?')) {
                          deleteUserData().then(() => {
                            localStorage.removeItem('hanziSamurai_save');
                            setSrsMap({});
                            setStageNum(1);
                            setGameStats(defaultStats());
                            setHskLevels(null);
                            setIsGuest(false);
                            setShowSettings(false);
                            setGameState('menu');
                          }).catch(e => {
                            console.warn('Delete failed:', e);
                            window.alert('Failed to delete data. Please try again or contact hello@alvaroga.com');
                          });
                        }
                      }}
                      className="text-[10px]"
                      style={{ color: '#a04040', padding: 0, background: 'none', border: 'none' }}
                    >
                      Delete My Data
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Feedback modal */}
        {showFeedback && (
          <div className="absolute inset-0 flex items-center justify-center z-50" style={{ background: 'rgba(20,12,8,0.85)', backdropFilter: 'blur(4px)' }} onClick={() => setShowFeedback(false)}>
            <div className="rounded-xl p-5 w-80 max-w-[90vw]" style={{ background: 'linear-gradient(160deg, #2a1c14 0%, #1e140e 100%)', border: '1px solid #4a3a2a', boxShadow: '0 8px 32px rgba(0,0,0,0.5)' }} onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold tracking-wide" style={{ color: '#c8a050', fontFamily: 'Cinzel, serif' }}>Send Feedback</h3>
                <button onClick={() => setShowFeedback(false)} className="text-sm" style={{ color: '#7a6a52', padding: 0, background: 'none', border: 'none' }}>✕</button>
              </div>

              {feedbackSent ? (
                <div className="text-center py-4">
                  <p style={{ fontSize: '24px', marginBottom: '8px' }}>🙏</p>
                  <p style={{ fontSize: '12px', color: '#a0d0b0', marginBottom: '4px' }}>Thank you for your feedback!</p>
                  <p style={{ fontSize: '10px', color: '#6a5a4a' }}>Your message has been sent.</p>
                  <button
                    onClick={() => setShowFeedback(false)}
                    className="mt-4 px-4 py-1.5 rounded text-xs font-bold"
                    style={{ background: '#3a2a1a', color: '#c8a050', border: '1px solid #4a3a2a' }}
                  >
                    Close
                  </button>
                </div>
              ) : (
                <>
                  <p style={{ fontSize: '10px', color: '#7a6a55', marginBottom: '10px', lineHeight: 1.5 }}>
                    Bug reports, ideas, or anything on your mind — we read every message.
                  </p>
                  <textarea
                    value={feedbackText}
                    onChange={e => setFeedbackText(e.target.value)}
                    placeholder="Write your feedback here..."
                    rows={4}
                    className="w-full rounded-lg text-xs resize-none focus:outline-none"
                    style={{
                      background: '#1a120c',
                      color: '#d4c4a0',
                      border: '1px solid #3a2a1a',
                      padding: '10px 12px',
                      fontFamily: 'inherit',
                      lineHeight: 1.6,
                    }}
                    autoFocus
                  />
                  <div className="flex items-center justify-between mt-3">
                    <span style={{ fontSize: '9px', color: '#4a3a2a' }}>{feedbackText.length}/1000</span>
                    <button
                      onClick={() => {
                        if (!feedbackText.trim() || feedbackText.length > 1000) return;
                        submitFeedback({
                          message: feedbackText.trim(),
                          stage: stageNum,
                          words: Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0).length,
                          hsk: hskLevels ? hskLevels.map((on, i) => on ? i + 1 : null).filter(Boolean).join('+') : 'auto',
                          platform: isMobile ? 'mobile' : 'desktop',
                          user: user?.displayName || (isGuest ? 'guest' : 'anon'),
                        }).then(() => {
                          setFeedbackSent(true);
                        }).catch((err) => {
                          console.error('Feedback submit failed:', err);
                          alert('Failed to send feedback. Please try again.');
                        });
                      }}
                      disabled={!feedbackText.trim() || feedbackText.length > 1000}
                      className="px-5 py-1.5 rounded text-xs font-bold transition-all"
                      style={{
                        background: feedbackText.trim() && feedbackText.length <= 1000 ? '#a52422' : '#2a1a12',
                        color: feedbackText.trim() && feedbackText.length <= 1000 ? '#f5e6d0' : '#5a4a3a',
                        border: 'none',
                        cursor: feedbackText.trim() && feedbackText.length <= 1000 ? 'pointer' : 'not-allowed',
                      }}
                    >
                      Send
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* News / Release Notes modal */}
        {showNews && (
          <div className="absolute inset-0 flex items-center justify-center z-50" style={{ background: 'rgba(20,12,8,0.85)', backdropFilter: 'blur(4px)' }} onClick={() => setShowNews(false)}>
            <div className="rounded-xl p-5 w-80 max-w-[90vw] max-h-[80dvh] overflow-y-auto" style={{ background: 'linear-gradient(160deg, #2a1c14 0%, #1e140e 100%)', border: '1px solid #4a3a2a', boxShadow: '0 8px 32px rgba(0,0,0,0.5)' }} onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold tracking-wide" style={{ color: '#c8a050', fontFamily: 'Cinzel, serif' }}>What's New</h3>
                <button onClick={() => setShowNews(false)} className="text-sm" style={{ color: '#7a6a52', padding: 0, background: 'none', border: 'none' }}>✕</button>
              </div>

              <div className="space-y-4">
                {/* --- Release entries --- */}
                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#d4c4a0' }}>v0.7.1</span>
                    <span style={{ fontSize: '9px', color: '#5a4a3a', letterSpacing: '0.05em' }}>Feb 2026</span>
                  </div>
                  <ul className="space-y-1" style={{ paddingLeft: '12px', listStyleType: 'none' }}>
                    {[
                      'HSK level selection on new game',
                      'Intro story with typewriter animation',
                      'Improved skill word diversity',
                      'Tutorial hints for new players',
                      'Voice recognition (push-to-talk)',
                      'Feedback & news from main menu',
                    ].map((item, i) => (
                      <li key={i} style={{ fontSize: '10px', color: '#8a7a6a', lineHeight: 1.6, position: 'relative' }}>
                        <span style={{ position: 'absolute', left: '-10px', color: '#5a4a3a' }}>·</span>
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>

                <div style={{ height: '1px', background: 'linear-gradient(90deg, transparent, #3a2a1a, transparent)' }} />

                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#d4c4a0' }}>v0.6.0</span>
                    <span style={{ fontSize: '9px', color: '#5a4a3a', letterSpacing: '0.05em' }}>Jan 2026</span>
                  </div>
                  <ul className="space-y-1" style={{ paddingLeft: '12px', listStyleType: 'none' }}>
                    {[
                      'Cloud saves with Google sign-in',
                      'SM-2 spaced repetition system',
                      'Endless review mode',
                      'Vocabulary browser with SRS stats',
                      'Stage progression & statistics',
                    ].map((item, i) => (
                      <li key={i} style={{ fontSize: '10px', color: '#8a7a6a', lineHeight: 1.6, position: 'relative' }}>
                        <span style={{ position: 'absolute', left: '-10px', color: '#5a4a3a' }}>·</span>
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>

                <div style={{ height: '1px', background: 'linear-gradient(90deg, transparent, #3a2a1a, transparent)' }} />

                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#d4c4a0' }}>v0.5.0</span>
                    <span style={{ fontSize: '9px', color: '#5a4a3a', letterSpacing: '0.05em' }}>Dec 2025</span>
                  </div>
                  <ul className="space-y-1" style={{ paddingLeft: '12px', listStyleType: 'none' }}>
                    {[
                      'Core gameplay: side-scrolling action',
                      'Four elemental skills system',
                      'HSK 1-3 vocabulary (2,194 words)',
                      'Enemy types & boss encounters',
                      'Sound effects & dynamic music',
                    ].map((item, i) => (
                      <li key={i} style={{ fontSize: '10px', color: '#8a7a6a', lineHeight: 1.6, position: 'relative' }}>
                        <span style={{ position: 'absolute', left: '-10px', color: '#5a4a3a' }}>·</span>
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================
  // VOCABULARY SCREEN — Only studied words, grouped by HSK level
  // ============================================================
  if (gameState === 'vocabulary') {
    const searchLower = vocabSearch.toLowerCase().trim();
    const searchNorm = stripTones(vocabSearch.trim());
    const isStudied = (v) => srsMap[v.id]?.lastSeen > 0;
    const totalStudied = ALL_VOCAB.filter(isStudied).length;

    // Filter vocab: only show studied words, then by HSK level and search
    let filtered = ALL_VOCAB.filter(isStudied);
    if (vocabHskFilter > 0) filtered = filtered.filter(v => (v.hsk || 1) === vocabHskFilter);
    if (searchLower) {
      filtered = filtered.filter(v =>
        v.hanzi.includes(searchLower) ||
        v.english.toLowerCase().includes(searchLower) ||
        stripTones(v.pinyin).includes(searchNorm)
      );
    }

    // Sort within each level (or globally if sorting is active)
    const getMastery = (v) => Math.min(5, Math.floor((srsMap[v.id]?.repetitions || 0) / 2));
    if (vocabSort === 'alpha') filtered.sort((a, b) => a.pinyin.localeCompare(b.pinyin));
    else if (vocabSort === 'alpha-desc') filtered.sort((a, b) => b.pinyin.localeCompare(a.pinyin));
    else if (vocabSort === 'mastery') filtered.sort((a, b) => getMastery(a) - getMastery(b) || a.pinyin.localeCompare(b.pinyin));
    else if (vocabSort === 'mastery-desc') filtered.sort((a, b) => getMastery(b) - getMastery(a) || a.pinyin.localeCompare(b.pinyin));

    // Group by HSK level
    const byLevel = {};
    for (const v of filtered) {
      const lvl = v.hsk || 1;
      if (!byLevel[lvl]) byLevel[lvl] = [];
      byLevel[lvl].push(v);
    }
    const levels = Object.keys(byLevel).sort((a, b) => a - b);

    // Flat ordered list for modal swipe navigation (respects current sort + filters)
    const flatVocabList = levels.flatMap(lvl => byLevel[lvl]);

    // HSK level totals for progress bars
    const hskTotals = {};
    for (const v of ALL_VOCAB) {
      const lvl = v.hsk || 1;
      hskTotals[lvl] = (hskTotals[lvl] || 0) + 1;
    }
    const hskStudied = {};
    for (const v of ALL_VOCAB) {
      if (isStudied(v)) {
        const lvl = v.hsk || 1;
        hskStudied[lvl] = (hskStudied[lvl] || 0) + 1;
      }
    }

    const levelColors = {
      1: { bg: 'bg-emerald-900/40', border: 'border-emerald-700/60', badge: 'bg-emerald-700 text-emerald-100', bar: 'bg-emerald-500', text: 'text-emerald-400' },
      2: { bg: 'bg-sky-900/40', border: 'border-sky-700/60', badge: 'bg-sky-700 text-sky-100', bar: 'bg-sky-500', text: 'text-sky-400' },
      3: { bg: 'bg-violet-900/40', border: 'border-violet-700/60', badge: 'bg-violet-700 text-violet-100', bar: 'bg-violet-500', text: 'text-violet-400' },
    };

    // Use full viewport in portrait, constrained layout in landscape
    const vocabContainer = isMobile ? 'w-screen h-[100dvh]' : landscapeContainer;
    const vocabStyle = isMobile ? {} : landscapeStyle;

    return (
      <div className={`${vocabContainer} bg-gradient-to-b from-stone-950 to-stone-900 flex flex-col overflow-hidden relative`} style={{ ...vocabStyle, paddingTop: 'env(safe-area-inset-top, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
        {/* Header */}
        <div className="px-3 md:px-4 py-2 border-b border-stone-700/50 shrink-0">
          <div className="flex justify-between items-center">
            <div>
              <h2 className="text-base md:text-xl font-bold text-amber-400">{vocabTab === 'words' ? '📖 Vocabulary' : '⚔️ Battle Cries'}</h2>
              <p className="text-stone-400 text-[10px] md:text-xs">{vocabTab === 'words' ? `${totalStudied} / ${ALL_VOCAB.length} words studied` : `${encounteredDialogues.length} / ${ENEMY_DIALOGUES.length} collected`}</p>
            </div>
            <div className="flex gap-1 md:gap-2">
              <button onClick={() => setVocabTab(vocabTab === 'words' ? 'cries' : 'words')} className={`px-2 md:px-3 py-1 rounded text-[10px] md:text-xs font-bold transition-colors ${vocabTab === 'cries' ? 'bg-red-700 text-red-100' : 'bg-stone-700 text-stone-400 hover:bg-stone-600'}`}>{vocabTab === 'words' ? '⚔️ Cries' : '📖 Words'}</button>
              <button onClick={() => { setGameState('menu'); setVocabSearch(''); setVocabHskFilter(0); setVocabSort('default'); setVocabTab('words'); setVocabDetail(null); }} className="px-2 md:px-3 py-1 bg-stone-700 text-stone-300 rounded hover:bg-stone-600 text-[10px] md:text-xs">✕ Back</button>
            </div>
          </div>

          {/* Search + HSK filter (words tab only) */}
          {vocabTab === 'words' && (
            <>
              <div className={`flex ${isPortrait ? 'flex-col' : 'flex-row'} gap-1.5 mt-2`}>
                <div className="relative flex-1">
                  <input
                    type="text"
                    placeholder="Search hanzi, pinyin, or meaning..."
                    value={vocabSearch}
                    onChange={(e) => setVocabSearch(e.target.value)}
                    className="w-full bg-stone-800 border border-stone-600 rounded px-3 py-1.5 text-stone-200 text-xs placeholder-stone-500 focus:outline-none focus:border-amber-500/70 transition-colors"
                  />
                  {vocabSearch && (
                    <button onClick={() => setVocabSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-300 text-xs">✕</button>
                  )}
                </div>
                <div className="flex gap-1 shrink-0">
                  {[0, 1, 2, 3].map(lvl => (
                    <button
                      key={lvl}
                      onClick={() => setVocabHskFilter(vocabHskFilter === lvl ? 0 : lvl)}
                      className={`px-2 py-1 rounded text-[10px] md:text-xs font-bold transition-colors ${
                        vocabHskFilter === lvl ? 'bg-amber-600 text-white' : 'bg-stone-700 text-stone-400 hover:bg-stone-600'
                      }`}
                    >
                      {lvl === 0 ? 'All' : `HSK ${lvl}`}
                    </button>
                  ))}
                  <div className="w-px bg-stone-700/50 mx-0.5" />
                  <button
                    onClick={() => setVocabSort(s => s === 'alpha' ? 'alpha-desc' : s === 'alpha-desc' ? 'default' : 'alpha')}
                    className={`px-2 py-1 rounded text-[10px] md:text-xs font-bold transition-colors whitespace-nowrap ${
                      vocabSort.startsWith('alpha') ? 'bg-amber-600 text-white' : 'bg-stone-700 text-stone-400 hover:bg-stone-600'
                    }`}
                  >
                    {vocabSort === 'alpha' ? 'A → Z' : vocabSort === 'alpha-desc' ? 'Z → A' : 'A-Z'}
                  </button>
                  <button
                    onClick={() => setVocabSort(s => s === 'mastery-desc' ? 'mastery' : s === 'mastery' ? 'default' : 'mastery-desc')}
                    className={`px-2 py-1 rounded text-[10px] md:text-xs font-bold transition-colors whitespace-nowrap ${
                      vocabSort.startsWith('mastery') ? 'bg-amber-600 text-white' : 'bg-stone-700 text-stone-400 hover:bg-stone-600'
                    }`}
                  >
                    {vocabSort === 'mastery-desc' ? 'Best ↓' : vocabSort === 'mastery' ? 'Worst ↓' : 'Mastery'}
                  </button>
                </div>
              </div>
              {(vocabSearch || vocabHskFilter > 0) && (
                <p className="text-stone-500 text-[10px] mt-1">{filtered.length} words found</p>
              )}
            </>
          )}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-2 md:px-4 pb-2">
          {vocabTab === 'cries' ? (
            /* ===== BATTLE CRIES TAB ===== */
            encounteredDialogues.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-stone-500">
                <p className="text-2xl mb-2">⚔️</p>
                <p className="text-sm">No battle cries collected yet</p>
                <p className="text-[10px] mt-1">Defeat enemies to discover their battle cries!</p>
              </div>
            ) : (
              <div className={`grid gap-1.5 mt-2 ${isPortrait ? 'grid-cols-1' : 'grid-cols-2 md:grid-cols-3'}`}>
                {encounteredDialogues.map((d, i) => (
                  <div
                    key={i}
                    className="bg-red-950/30 border border-red-800/40 rounded px-2.5 py-1.5 flex items-center gap-2"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="text-base md:text-lg font-bold text-white leading-tight">{d.hanzi}</div>
                      <div className="text-[10px] md:text-xs text-red-300 leading-tight">{d.pinyin}</div>
                      <div className="text-[9px] md:text-[10px] text-stone-400 leading-tight truncate">{d.english}</div>
                    </div>
                    <button
                      onClick={() => speakChineseMale(d.hanzi)}
                      className="shrink-0 w-7 h-7 rounded-full bg-red-800/50 hover:bg-red-700/60 flex items-center justify-center text-red-200 text-sm transition-colors"
                    >🔊</button>
                  </div>
                ))}
              </div>
            )
          ) : (
            /* ===== WORDS TAB ===== */
            filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-stone-500">
                <p className="text-sm">{searchLower ? 'No words match your search' : 'Play stages to discover new words!'}</p>
              </div>
            ) : (
              levels.map(lvl => {
                const words = byLevel[lvl];
                const studiedInLevel = hskStudied[lvl] || 0;
                const total = hskTotals[lvl] || words.length;
                const pct = Math.round((studiedInLevel / total) * 100);
                const c = levelColors[lvl] || levelColors[1];

                return (
                  <div key={lvl} className="mb-3">
                    <div className="flex items-center gap-2 mb-1.5 sticky top-0 bg-stone-950 py-1.5 z-10">
                      <span className={`${c.badge} text-[10px] md:text-xs font-bold px-2 py-0.5 rounded`}>HSK {lvl}</span>
                      <div className="flex-1 h-1.5 bg-stone-800 rounded-full overflow-hidden">
                        <div className={`h-full ${c.bar} rounded-full transition-all`} style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-stone-500 text-[10px] md:text-xs">{studiedInLevel}/{total}</span>
                    </div>

                    <div className={`grid gap-1 ${isPortrait ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6'}`}>
                      {words.map((v, i) => {
                        const studied = isStudied(v);
                        const card = srsMap[v.id];
                        const reps = card?.repetitions || 0;
                        const mastery = Math.min(5, Math.floor(reps / 2));

                        return (
                          <div
                            key={i}
                            onClick={() => { if (studied) { setBreakdownOpen(false); setVocabDetail(v); } }}
                            className={`relative ${studied ? c.bg : 'bg-stone-900/40'} border ${studied ? c.border : 'border-stone-700/30'} rounded px-1.5 py-1 text-center ${!studied ? 'opacity-40' : 'cursor-pointer active:scale-95 transition-transform'}`}
                          >
                            {MULTI_MEANING.has(v.hanzi) && (() => {
                              const allIds = HANZI_TO_IDS[v.hanzi];
                              const unlockedCount = allIds.filter(id => srsMap[id]?.lastSeen > 0).length;
                              if (unlockedCount < 2) return null;
                              const thisIdx = allIds.indexOf(v.id);
                              const unlockedBefore = allIds.slice(0, thisIdx + 1).filter(id => srsMap[id]?.lastSeen > 0).length;
                              return <span className="absolute top-0.5 right-1 text-[7px] text-amber-500/70 font-mono">{unlockedBefore}/{unlockedCount}</span>;
                            })()}
                            <div className={`font-bold leading-tight ${studied ? 'text-white' : 'text-stone-500'} ${v.hanzi.length <= 2 ? 'text-lg md:text-xl' : v.hanzi.length === 3 ? 'text-sm md:text-base' : 'text-xs md:text-sm'}`}>{v.hanzi}</div>
                            <div className={`text-[10px] md:text-[11px] leading-tight truncate ${studied ? 'text-amber-300' : 'text-stone-600'}`}>{v.pinyin}</div>
                            <div className={`text-[9px] md:text-[10px] leading-tight truncate ${studied ? 'text-stone-400' : 'text-stone-600'}`}>{v.english}</div>
                            {studied ? (
                              <div className="flex justify-center gap-px mt-0.5">
                                {[...Array(5)].map((_, s) => (
                                  <div key={s} className={`w-1.5 h-1.5 rounded-full ${s < mastery ? c.bar : 'bg-stone-700'}`} />
                                ))}
                              </div>
                            ) : (
                              <div className="text-stone-600 text-[7px] mt-0.5">—</div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )
          )}
        </div>

        {/* ===== VOCAB DETAIL MODAL ===== */}
        {vocabDetail && (() => {
          const dv = vocabDetail;
          const dvExamples = EXAMPLE_SENTENCES[dv.id] || [];
          const dvCard = srsMap[dv.id];
          const dvReps = dvCard?.repetitions || 0;
          const dvMastery = Math.min(5, Math.floor(dvReps / 2));
          const dvLvl = dv.hsk || 1;
          const dvC = levelColors[dvLvl] || levelColors[1];
          // Swipe navigation: find current index in the flat ordered list
          const dvIdx = flatVocabList.findIndex(v => v.id === dv.id);
          const dvPrev = dvIdx > 0 ? flatVocabList[dvIdx - 1] : null;
          const dvNext = dvIdx < flatVocabList.length - 1 ? flatVocabList[dvIdx + 1] : null;
          const navSwipe = (target, dir) => {
            swipeHintShown.current = true;
            setSwipeAnim(dir === 'left' ? 'exit-left' : 'exit-right');
            setTimeout(() => {
              setBreakdownOpen(false);
              setVocabDetail(target);
              setSwipeAnim(dir === 'left' ? 'enter-right' : 'enter-left');
              setTimeout(() => setSwipeAnim(null), 250);
            }, 150);
          };

          // Pick the right animation
          const cardStyle = swipeAnim === 'exit-left'
            ? { animation: 'swipeExitLeft 0.15s ease-in forwards' }
            : swipeAnim === 'exit-right'
            ? { animation: 'swipeExitRight 0.15s ease-in forwards' }
            : swipeAnim === 'enter-left'
            ? { animation: 'swipeEnterLeft 0.25s ease-out forwards' }
            : swipeAnim === 'enter-right'
            ? { animation: 'swipeEnterRight 0.25s ease-out forwards' }
            : { animation: 'fadeInUp 0.25s ease-out' };

          return (
            <div
              className="absolute inset-0 z-50 flex items-center justify-center"
              style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(6px)' }}
              onClick={(e) => { if (e.target === e.currentTarget) { setSwipeAnim(null); setVocabDetail(null); } }}
            >
              <div
                className="bg-stone-950 border border-stone-700/50 rounded-2xl w-[92%] max-w-sm shadow-2xl"
                style={cardStyle}
                onTouchStart={(e) => { e.currentTarget._swipeX = e.touches[0].clientX; e.currentTarget._swipeY = e.touches[0].clientY; }}
                onTouchEnd={(e) => {
                  const dx = e.changedTouches[0].clientX - (e.currentTarget._swipeX || 0);
                  const dy = e.changedTouches[0].clientY - (e.currentTarget._swipeY || 0);
                  if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
                    if (dx < 0 && dvNext) navSwipe(dvNext, 'left');
                    else if (dx > 0 && dvPrev) navSwipe(dvPrev, 'right');
                  }
                }}
              >
                {/* Header row: hanzi + details + close */}
                <div className="flex items-center gap-3 px-4 pt-3 pb-2">
                  {fontReady && <div className={`text-white font-bold leading-none shrink-0 ${dv.hanzi.length <= 2 ? 'text-4xl' : dv.hanzi.length === 3 ? 'text-3xl' : 'text-2xl'}`} style={{ fontFamily: "'Ma Shan Zheng', cursive", letterSpacing: dv.hanzi.length >= 3 ? '0.05em' : '0' }}>{dv.hanzi}</div>}
                  <div className="flex-1 min-w-0">
                    <div className="text-base text-amber-300 font-medium leading-tight">{dv.pinyin}</div>
                    <div className="text-xs text-stone-400 leading-tight truncate">{dv.english}</div>
                  </div>
                  <button
                    onClick={() => speakChinese(dv.hanzi)}
                    className="shrink-0 w-7 h-7 rounded-full bg-stone-800/60 hover:bg-stone-700/60 flex items-center justify-center text-stone-300 text-xs transition-colors"
                  >🔊</button>
                  <button onClick={() => { setSwipeAnim(null); setVocabDetail(null); }} className="shrink-0 text-stone-600 hover:text-stone-400 text-xs transition-colors ml-0.5">✕</button>
                </div>

                {/* Subtle swipe hint — fades out after first swipe */}
                {flatVocabList.length > 1 && !swipeHintShown.current && (
                  <div className="text-center pb-1" style={{ animation: 'fadeInUp 0.6s ease-out 1s both' }}>
                    <span className="text-[9px] text-stone-600 tracking-wide">‹ swipe to browse ›</span>
                  </div>
                )}

                {/* HSK badge + mastery — inline bar */}
                <div className="flex items-center gap-3 px-4 pb-2">
                  <span className={`${dvC.badge} text-[9px] font-bold px-1.5 py-0.5 rounded`}>HSK {dvLvl}</span>
                  <div className="flex items-center gap-1">
                    <span className="text-stone-600 text-[9px]">Mastery</span>
                    <div className="flex gap-0.5">
                      {[...Array(5)].map((_, s) => (
                        <div key={s} className={`w-1.5 h-1.5 rounded-full ${s < dvMastery ? dvC.bar : 'bg-stone-700'}`} />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Character breakdown for multi-char words — collapsible */}
                {WORD_BREAKDOWN[dv.hanzi] && (
                  <div className="px-4 pb-2">
                    <button
                      onClick={() => setBreakdownOpen(o => !o)}
                      className="flex items-center gap-1 w-full text-left group"
                    >
                      <span className={`text-stone-600 text-[9px] transition-transform ${breakdownOpen ? 'rotate-90' : ''}`}>▶</span>
                      <span className="text-stone-600 text-[9px] uppercase tracking-wider font-bold group-hover:text-stone-400 transition-colors">Character Breakdown</span>
                    </button>
                    {breakdownOpen && (
                      <div className="flex items-center gap-1 flex-wrap mt-1" style={{ animation: 'fadeInUp 0.15s ease-out' }}>
                        {WORD_BREAKDOWN[dv.hanzi].map((part, i) => (
                          <React.Fragment key={i}>
                            {i > 0 && <span className="text-stone-600 text-xs">+</span>}
                            <div className="bg-stone-900/60 border border-stone-800/40 rounded-lg px-2 py-1 text-center min-w-[36px]">
                              <div className="text-white text-sm font-bold">{part.char}</div>
                              <div className="text-stone-500 text-[8px] leading-tight">{part.meaning}</div>
                            </div>
                          </React.Fragment>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Divider */}
                <div className="border-t border-stone-800/50 mx-4" />

                {/* Example sentences — compact */}
                {dvExamples.length > 0 ? (
                  <div className="px-4 py-2.5 space-y-1.5">
                    <p className="text-stone-600 text-[9px] uppercase tracking-wider font-bold">Examples</p>
                    {dvExamples.map((ex, i) => (
                      <div key={i} className="bg-stone-900/50 border border-stone-800/30 rounded-lg px-2.5 py-1.5">
                        <div className="flex items-start justify-between gap-1.5">
                          <div className="min-w-0 flex-1">
                            <div className="text-xs text-white leading-snug">{ex.zh}</div>
                            <div className="text-[9px] text-amber-400/60 leading-snug">{ex.py}</div>
                            <div className="text-[9px] text-stone-500 leading-snug">{ex.en}</div>
                          </div>
                          <button
                            onClick={() => speakChinese(ex.zh)}
                            className="shrink-0 mt-0.5 w-5 h-5 rounded-full bg-stone-800/50 hover:bg-stone-700/50 flex items-center justify-center text-stone-500 text-[9px] transition-colors"
                          >🔊</button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="px-4 py-3 text-center">
                    <p className="text-stone-600 text-xs">No examples available yet</p>
                  </div>
                )}

                {/* Other meanings of this character — only show siblings the player has already studied */}
                {MULTI_MEANING.has(dv.hanzi) && (() => {
                  const studiedSiblings = HANZI_TO_IDS[dv.hanzi]
                    .filter(id => id !== dv.id)
                    .map(id => VOCAB_BY_ID[id])
                    .filter(sib => sib && srsMap[sib.id]?.lastSeen > 0);
                  if (studiedSiblings.length === 0) return null;
                  return (
                    <div className="px-4 pb-3">
                      <div className="border-t border-stone-800/50 pt-2 mt-0.5">
                        <p className="text-stone-600 text-[9px] uppercase tracking-wider font-bold mb-1">Other meanings of {dv.hanzi}</p>
                        {studiedSiblings.map(sib => (
                          <div
                            key={sib.id}
                            onClick={() => { setBreakdownOpen(false); setVocabDetail(sib); }}
                            className="flex items-center gap-2 py-1 cursor-pointer hover:bg-stone-800/30 rounded px-1 -mx-1"
                          >
                            <span className="text-white text-xs font-medium">{sib.english}</span>
                            <span className="text-stone-600 text-[8px]">{sib.pinyin}</span>
                            <span className="text-green-500 text-[8px]">✓</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          );
        })()}
      </div>
    );
  }

  // ============================================================
  // STATS SCREEN
  // ============================================================
  if (gameState === 'stats') {
    const wordsLearned = Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0).length;
    const st = gameStats;
    const formatTime = (secs) => {
      const s = secs || 0;
      if (s < 60) return `${s}s`;
      if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`;
      return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
    };
    const statItems = [
      { label: 'Words Learned', value: wordsLearned, icon: '📖', color: '#4ade80' },
      { label: 'Current Stage', value: stageNum, icon: '🏯', color: '#fbbf24' },
      { label: 'Stages Completed', value: st.stagesCompleted || 0, icon: '⚔', color: '#f87171' },
      { label: 'Games Played', value: st.gamesPlayed || 0, icon: '🎮', color: '#60a5fa' },
      { label: 'Enemies Defeated', value: st.enemiesDefeated || 0, icon: '💀', color: '#c084fc' },
      { label: 'Time Played', value: formatTime(st.timePlayed), icon: '⏱', color: '#fb923c' },
      { label: 'Highest Endless Wave', value: st.highestWave || 0, icon: '∞', color: '#e879f9' },
      { label: 'Longest Combo', value: st.longestCombo || 0, icon: '🔥', color: '#f43f5e' },
    ];

    const vocabContainer = isMobile ? 'w-screen h-[100dvh]' : landscapeContainer;
    const vocabStyle = isMobile ? {} : landscapeStyle;

    return (
      <div className={`${vocabContainer} bg-gradient-to-b from-slate-950 to-slate-900 flex flex-col overflow-hidden`} style={{ ...vocabStyle, paddingTop: 'env(safe-area-inset-top, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
        {/* Header */}
        <div className="px-3 md:px-4 py-2 border-b border-slate-700/50 shrink-0">
          <div className="flex justify-between items-center">
            <div>
              <h2 className="text-base md:text-xl font-bold text-blue-400">📊 Stats</h2>
              <p className="text-slate-400 text-[10px] md:text-xs">Your journey so far</p>
            </div>
            <button onClick={() => setGameState('menu')} className="px-2 md:px-3 py-1 bg-slate-700 text-slate-300 rounded hover:bg-slate-600 text-[10px] md:text-xs">✕ Back</button>
          </div>
        </div>

        {/* Stats grid */}
        <div className="flex-1 overflow-y-auto p-3 md:p-4">
          <div className={`grid ${isPortrait ? 'grid-cols-2' : 'grid-cols-4'} gap-2 md:gap-3`}>
            {statItems.map((item, i) => (
              <div key={i} className="bg-slate-800/60 rounded-lg p-3 text-center border border-slate-700/40" style={{ animation: `fadeInUp 0.3s ease-out ${i * 0.05}s both` }}>
                <div className="text-xl md:text-2xl mb-1">{item.icon}</div>
                <div className="text-lg md:text-2xl font-bold" style={{ color: item.color }}>{item.value}</div>
                <div className="text-[9px] md:text-xs text-slate-400 mt-0.5">{item.label}</div>
              </div>
            ))}
          </div>

          {/* HSK Progress */}
          <div className="mt-4">
            <h3 className="text-xs font-bold text-slate-300 mb-2">HSK Progress</h3>
            {[1, 2, 3].map(lvl => {
              const total = ALL_VOCAB.filter(v => v.hsk === lvl).length;
              const studied = ALL_VOCAB.filter(v => v.hsk === lvl && srsMap[v.id]?.lastSeen > 0).length;
              const pct = total > 0 ? Math.round((studied / total) * 100) : 0;
              const colors = { 1: '#10b981', 2: '#3b82f6', 3: '#8b5cf6' };
              return (
                <div key={lvl} className="mb-2">
                  <div className="flex justify-between text-[10px] md:text-xs mb-0.5">
                    <span style={{ color: colors[lvl] }}>HSK {lvl}</span>
                    <span className="text-slate-400">{studied}/{total} ({pct}%)</span>
                  </div>
                  <div className="h-2 bg-slate-700/50 rounded-full overflow-hidden">
                    <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: colors[lvl] }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ============================================================
  // REVIEW SCREEN - Rate each collected scroll
  // ============================================================
  if (gameState === 'review') {
    const currentWord = reviewData[reviewIndex];
    const allRated = Object.keys(reviewRatings).length >= reviewData.length;

    // Rating descriptions
    const ratingOptions = [
      { value: 0, label: '不认识', desc: "Didn't know this", color: 'bg-red-600 hover:bg-red-500' },
      { value: 3, label: '完全忘了', desc: 'Forgot it completely', color: 'bg-orange-600 hover:bg-orange-500' },
      { value: 4, label: '有点难', desc: 'Hard to remember', color: 'bg-yellow-600 hover:bg-yellow-500' },
      { value: 5, label: '记住了', desc: 'Remembered easily', color: 'bg-green-600 hover:bg-green-500' },
    ];

    const handleRate = (rating) => {
      // Update SRS with the rating
      const newMap = { ...srsMap };
      const card = newMap[currentWord.id] || newSrsCard();
      newMap[currentWord.id] = sm2Update(card, rating);
      setSrsMap(newMap);

      // Save rating and move to next
      setReviewRatings({ ...reviewRatings, [currentWord.id]: rating });
      setReviewRevealed(false);

      if (reviewIndex < reviewData.length - 1) {
        setReviewIndex(reviewIndex + 1);
      }
    };

    const handleFinish = () => {
      setReviewIndex(0);
      setReviewRatings({});
      setReviewRevealed(false);
      // stageNum was already incremented on stage completion, so save current values
      saveGame(stageNum, srsMap);
      const skills = selectStageSkills(ALL_VOCAB, srsMap, stageNum, hskLevels);
      setStageSkills(skills);
      setGameState('skillSelect');
    };

    // Get example sentences for current word
    const examples = currentWord ? (EXAMPLE_SENTENCES[currentWord.id] || []) : [];
    // SRS card info
    const srsCard = currentWord ? (srsMap[currentWord.id] || null) : null;
    const reps = srsCard?.repetitions || 0;
    const mastery = Math.min(5, Math.floor(reps / 2));

    // ===== REVIEW INTRO — dreamy night preamble =====
    if (reviewIntro) {
      return (
        <div
          className={`${landscapeContainer} bg-gradient-to-b from-indigo-950 via-slate-950 to-indigo-950 flex flex-col items-center justify-center cursor-pointer select-none`}
          style={{ ...landscapeStyle, paddingTop: 'calc(16px + env(safe-area-inset-top, 0px))', paddingRight: 'calc(16px + env(safe-area-inset-right, 0px))', paddingBottom: 'calc(16px + env(safe-area-inset-bottom, 0px))', paddingLeft: 'calc(16px + env(safe-area-inset-left, 0px))' }}
          onClick={() => setReviewIntro(false)}
        >
          <div className="max-w-md px-6 text-center" style={{ animation: 'dreamFadeIn 3.5s ease-in' }}>
            <p className="text-lg md:text-2xl text-indigo-200/90 leading-relaxed font-light italic" style={{ fontFamily: "'Georgia', serif" }}>
              The scrolls are returning to you in dreams… almost as if forgetting them was never an option.
            </p>
          </div>
          <p className="text-indigo-500/50 text-[10px] md:text-xs mt-8 animate-pulse" style={{ opacity: 0, animation: 'dreamFadeIn 1.5s ease-in 3s forwards' }}>tap to continue</p>
        </div>
      );
    }

    return (
      <div className={`${landscapeContainer} bg-gradient-to-b from-stone-950 via-green-950 to-stone-950 flex flex-col overflow-hidden`} style={{ ...landscapeStyle, animation: 'screenFadeIn 0.6s ease-out', paddingTop: 'calc(4px + env(safe-area-inset-top, 0px))', paddingRight: 'calc(4px + env(safe-area-inset-right, 0px))', paddingBottom: 'calc(4px + env(safe-area-inset-bottom, 0px))', paddingLeft: 'calc(4px + env(safe-area-inset-left, 0px))' }}>

        {!allRated && currentWord ? (
          <>
            {/* Top bar: progress + stage info */}
            <div className="flex items-center justify-between px-3 py-1 shrink-0">
              <div className="flex items-center gap-2">
                {reviewRevealed && reviewIndex > 0 && (
                  <button
                    onClick={() => {
                      // Go back to previous word in revealed state, remove its rating so it can be re-rated
                      const prevWord = reviewData[reviewIndex - 1];
                      const newRatings = { ...reviewRatings };
                      delete newRatings[prevWord.id];
                      setReviewRatings(newRatings);
                      setReviewIndex(reviewIndex - 1);
                      setReviewRevealed(true);
                    }}
                    className="text-stone-500 hover:text-stone-300 text-[10px] md:text-xs transition-colors"
                  >← Back</button>
                )}
                <span className="text-green-400 text-[10px] md:text-xs font-bold">Stage {stageNum - 1}</span>
                <div className="flex gap-0.5">
                  {reviewData.map((_, i) => (
                    <div
                      key={i}
                      className={`w-1.5 h-1.5 md:w-2 md:h-2 rounded-full transition-colors ${
                        reviewRatings[reviewData[i]?.id] !== undefined
                          ? 'bg-green-400'
                          : i === reviewIndex
                          ? 'bg-white'
                          : 'bg-stone-700'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-stone-500 text-[10px] md:text-xs">{reviewIndex + 1}/{reviewData.length}</span>
              </div>
              <button
                onClick={() => { saveGame(stageNum, srsMap); setReviewIndex(0); setReviewRatings({}); setReviewRevealed(false); setGameState('menu'); }}
                className="text-stone-600 hover:text-stone-400 text-[10px] md:text-xs transition-colors"
              >Skip</button>
            </div>

            {/* Main learning area */}
            <div className="flex-1 flex flex-col px-3 overflow-y-auto min-h-0">

              {!reviewRevealed ? (
                /* ===== PRE-REVEAL: large centered hanzi ===== */
                <div
                  className="flex-1 flex flex-col items-center justify-center cursor-pointer select-none"
                  onClick={() => { setReviewRevealed(true); speakChinese(currentWord.hanzi); }}
                >
                  {fontReady && <div className={`text-white font-bold leading-tight ${currentWord.hanzi.length <= 2 ? 'text-5xl md:text-7xl' : currentWord.hanzi.length === 3 ? 'text-4xl md:text-6xl' : 'text-3xl md:text-5xl'}`} style={{ fontFamily: "'Ma Shan Zheng', cursive", letterSpacing: currentWord.hanzi.length >= 3 ? '0.08em' : '0' }}>{currentWord.hanzi}</div>}
                  <p className="text-stone-500 text-[10px] md:text-xs animate-pulse mt-2">{fontReady ? 'tap to reveal' : ''}</p>
                </div>
              ) : (
                /* ===== POST-REVEAL: vertically centered layout ===== */
                <div className="flex-1 flex flex-col items-center justify-center px-1" style={{ animation: 'fadeInUp 0.3s ease-out' }}>
                  <div className="w-full max-w-md flex flex-col gap-2">
                    {/* Header row: hanzi left + pinyin/meaning right + speaker */}
                    <div className="flex items-center gap-3">
                      {fontReady && <div className={`text-white font-bold leading-none shrink-0 ${currentWord.hanzi.length <= 2 ? 'text-3xl md:text-4xl' : currentWord.hanzi.length === 3 ? 'text-2xl md:text-3xl' : 'text-xl md:text-2xl'}`} style={{ fontFamily: "'Ma Shan Zheng', cursive", letterSpacing: currentWord.hanzi.length >= 3 ? '0.05em' : '0' }}>{currentWord.hanzi}</div>}
                      <div className="flex-1 min-w-0">
                        <div className="text-base md:text-lg text-green-300 font-medium leading-tight">{currentWord.pinyin}</div>
                        <div className="text-xs md:text-sm text-stone-400 leading-tight truncate">{currentWord.english}</div>
                        {MULTI_MEANING.has(currentWord.hanzi) && (() => {
                          const studiedAlts = HANZI_TO_IDS[currentWord.hanzi]
                            .filter(id => id !== currentWord.id && srsMap[id]?.lastSeen > 0)
                            .map(id => VOCAB_BY_ID[id]?.english)
                            .filter(Boolean);
                          return studiedAlts.length > 0 ? (
                            <div className="text-amber-500/70 text-[9px] leading-tight">
                              also: {studiedAlts.join(', ')}
                            </div>
                          ) : null;
                        })()}
                      </div>
                      <button
                        onClick={() => speakChinese(currentWord.hanzi)}
                        className="shrink-0 w-7 h-7 md:w-8 md:h-8 rounded-full bg-green-800/40 hover:bg-green-700/50 flex items-center justify-center text-green-200 text-xs md:text-sm transition-colors"
                      >🔊</button>
                      {reps > 0 && (
                        <div className="flex gap-0.5 shrink-0">
                          {[...Array(5)].map((_, s) => (
                            <div key={s} className={`w-1 h-1 md:w-1.5 md:h-1.5 rounded-full ${s < mastery ? 'bg-green-500' : 'bg-stone-700'}`} />
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Example sentences */}
                    {examples.length > 0 && (
                      <div className="space-y-1.5">
                        {examples.map((ex, i) => (
                          <div key={i} className="bg-stone-900/50 border border-stone-800/40 rounded-lg px-2.5 py-1.5">
                            <div className="flex items-start justify-between gap-1.5">
                              <div className="min-w-0 flex-1">
                                <div className="text-sm md:text-base text-white leading-snug">{ex.zh}</div>
                                <div className="text-[10px] md:text-xs text-green-400/70 leading-snug">{ex.py}</div>
                                <div className="text-[10px] md:text-xs text-stone-500 leading-snug">{ex.en}</div>
                              </div>
                              <button
                                onClick={() => speakChinese(ex.zh)}
                                className="shrink-0 w-5 h-5 md:w-6 md:h-6 rounded-full bg-stone-800/50 hover:bg-stone-700/50 flex items-center justify-center text-stone-500 text-[9px] md:text-[10px] transition-colors"
                              >🔊</button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Rating buttons — compact row */}
                    <div className="flex gap-1 pt-1">
                      {ratingOptions.map((opt) => (
                        <button
                          key={opt.value}
                          onClick={() => handleRate(opt.value)}
                          className={`${opt.color} text-white rounded-lg py-1.5 flex-1 text-center transition-all active:scale-95`}
                        >
                          <div className="text-[9px] md:text-xs font-bold leading-tight">{opt.label}</div>
                          <div className="text-[7px] md:text-[9px] opacity-70 leading-tight">{opt.desc}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </>
        ) : (
          /* ===== ALL RATED — Summary screen ===== */
          <div className="flex-1 flex flex-col items-center justify-center px-3">
            <h2 className="text-lg md:text-2xl font-bold text-green-400 mb-1">Stage {stageNum - 1} Complete!</h2>
            <p className="text-stone-400 text-xs md:text-sm mb-3">All {reviewData.length} words reviewed</p>
            <div className="grid grid-cols-7 gap-1 max-h-24 overflow-y-auto px-2 mb-3">
              {reviewData.map((v, i) => {
                const rating = reviewRatings[v.id];
                const bgColor = rating === 5 ? 'bg-green-600' : rating === 4 ? 'bg-yellow-600' : rating === 3 ? 'bg-orange-600' : 'bg-red-600';
                return (
                  <div key={i} className={`${bgColor}/60 p-1 rounded text-center`}>
                    <div className="text-sm md:text-lg text-white font-bold">{v.hanzi}</div>
                  </div>
                );
              })}
            </div>
            <button
              onClick={handleFinish}
              className="px-6 md:px-8 py-2 md:py-3 bg-green-600 text-white font-bold rounded-lg hover:bg-green-500 text-sm md:text-base transition-colors"
            >
              Next Stage →
            </button>
            <button
              onClick={() => { saveGame(stageNum, srsMap); setReviewIndex(0); setReviewRatings({}); setReviewRevealed(false); setGameState('menu'); }}
              className="mt-2 text-stone-600 hover:text-stone-400 text-[10px] md:text-xs transition-colors"
            >Back to Menu</button>
          </div>
        )}
      </div>
    );
  }

  // ============================================================
  // GAME OVER
  // ============================================================
  if (gameState === 'gameover') {
    const endlessWave = sRef.current?.endlessWave || 0;
    return (
      <div className={`${landscapeContainer} bg-gradient-to-b from-red-900 to-red-950 flex flex-col items-center justify-center p-2 md:p-4`} style={{ ...landscapeStyle, animation: 'screenFadeIn 0.8s ease-out', paddingTop: 'calc(8px + env(safe-area-inset-top, 0px))', paddingRight: 'calc(8px + env(safe-area-inset-right, 0px))', paddingBottom: 'calc(8px + env(safe-area-inset-bottom, 0px))', paddingLeft: 'calc(8px + env(safe-area-inset-left, 0px))' }}>
        <h2 className="text-2xl md:text-4xl font-bold text-red-400 mb-2 md:mb-4" style={{ animation: 'fadeInUp 0.6s ease-out 0.3s both' }}>Game Over</h2>
        <p className="text-red-200 mb-1 md:mb-2 text-sm md:text-base">{isEndless ? `Wave ${endlessWave}` : `Stage ${stageNum}`}</p>
        <p className="text-red-300 mb-4 md:mb-6 text-sm md:text-base">{isEndless ? `Enemies defeated: ${sRef.current?.enemiesKilled || 0}` : `Words collected: ${sRef.current?.collected?.length || 0}`}</p>
        <div className="flex gap-2 md:gap-4">
          <button
            onClick={() => {
              if (isEndless) {
                // Restart endless from wave 1
                const skills = selectStageSkills(ALL_VOCAB, srsMap, stageNum, hskLevels);
                setStageSkills(skills);
                setGameState('skillSelect');
              } else {
                saveGame(stageNum, srsMap);
                const skills = selectStageSkills(ALL_VOCAB, srsMap, stageNum, hskLevels);
                setStageSkills(skills);
                setGameState('skillSelect');
              }
            }}
            className="px-4 md:px-6 py-2 md:py-3 bg-red-600 text-white font-bold rounded-lg hover:bg-red-500 text-sm md:text-base min-h-[44px]"
          >
            Retry
          </button>
          <button onClick={() => { if (!isEndless) saveGame(stageNum, srsMap); setIsEndless(false); setGameState('menu'); }} className="px-4 md:px-6 py-2 md:py-3 bg-stone-600 text-white font-bold rounded-lg hover:bg-stone-500 text-sm md:text-base min-h-[44px]">
            Menu
          </button>
        </div>
      </div>
    );
  }

  // ============================================================
  // PLAYING
  // ============================================================
  return (
    <div ref={containerRef} className={`${landscapeContainer} relative overflow-hidden`} style={{ ...landscapeStyle, touchAction: 'none', background: '#2a3a5c' }}>
      <canvas ref={canvasRef} width={W} height={H} className="w-full h-full block" style={{ touchAction: 'none' }} tabIndex={0} onClick={tryFullscreen} />

      {/* Mobile Touch Controls */}
      {isMobile && (
        <div className="absolute inset-0 pointer-events-none z-30">
          {/* Left half: invisible joystick zone (movement + jump) */}
          <div
            className="absolute top-0 w-1/2 h-full pointer-events-auto"
            style={{ left: 'env(safe-area-inset-left, 0px)' }}
            onTouchStart={(e) => {
              e.preventDefault();
              tryFullscreen();
              const touch = e.touches[0];
              const rect = e.currentTarget.getBoundingClientRect();
              joystickRef.current.active = true;
              joystickRef.current.startX = touch.clientX;
              joystickRef.current.startY = touch.clientY;
              joystickRef.current.currentX = touch.clientX;
              joystickRef.current.currentY = touch.clientY;
            }}
            onTouchMove={(e) => {
              e.preventDefault();
              if (!joystickRef.current.active) return;
              const touch = e.touches[0];
              joystickRef.current.currentX = touch.clientX;
              joystickRef.current.currentY = touch.clientY;
              const dx = touch.clientX - joystickRef.current.startX;
              const dy = touch.clientY - joystickRef.current.startY;
              const deadzone = 12;
              // Horizontal movement
              touchRef.current.left = dx < -deadzone;
              touchRef.current.right = dx > deadzone;
              // Swipe up = jump (only trigger once per swipe)
              if (dy < -30 && !joystickRef.current.jumpTriggered) {
                joystickRef.current.jumpTriggered = true;
                handleTouchStart('jump');
                setTimeout(() => handleTouchEnd('jump'), 100);
              }
            }}
            onTouchEnd={(e) => {
              e.preventDefault();
              joystickRef.current.active = false;
              joystickRef.current.jumpTriggered = false;
              touchRef.current.left = false;
              touchRef.current.right = false;
            }}
            onTouchCancel={(e) => {
              e.preventDefault();
              joystickRef.current.active = false;
              joystickRef.current.jumpTriggered = false;
              touchRef.current.left = false;
              touchRef.current.right = false;
            }}
          />

          {/* Right side: Attack + Skill buttons */}
          <div className="absolute pointer-events-auto flex flex-col items-end gap-2" style={{ right: 'calc(8px + env(safe-area-inset-right, 0px))', bottom: 'calc(8px + env(safe-area-inset-bottom, 0px))' }}>
            {/* Skill buttons (2x2 grid) */}
            <div className="grid grid-cols-2 gap-1.5">
              {stageSkills.map((skill, i) => {
                const isCharging = chargingSkillIdx === i;
                const s = sRef.current;
                const onCooldown = s && s.skills[i] && s.skills[i].cooldown > 0;
                return (
                  <div key={i} className="relative w-[60px] h-[60px]">
                    <button
                      className="w-full h-full rounded-xl flex items-center justify-center border-2"
                      style={{
                        background: onCooldown ? '#333' : (isCharging ? `${skill.element.color}ee` : `${skill.element.color}cc`),
                        borderColor: onCooldown ? '#555' : (isCharging ? '#fff' : skill.element.color),
                        borderWidth: isCharging ? '3px' : '2px',
                        boxShadow: isCharging ? `0 0 24px ${skill.element.color}, 0 0 8px ${skill.element.color}, inset 0 0 12px rgba(255,255,255,0.2)` : 'none',
                        opacity: onCooldown ? 0.4 : 1,
                        padding: '1px',
                        animation: isCharging ? 'chargeGlow 0.4s ease-in-out infinite, chargeReady 0.5s ease-in-out infinite 0.6s' : 'none',
                        userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none',
                      }}
                      onTouchStart={(e) => { e.preventDefault(); handleTouchStart(`skill${i}`); }}
                      onTouchEnd={(e) => { e.preventDefault(); handleTouchEnd(`skill${i}`); }}
                      onTouchCancel={(e) => { e.preventDefault(); handleTouchEnd(`skill${i}`); }}
                    >
                      <span style={{ color: '#fff', fontSize: '11px', lineHeight: 1.1, fontWeight: 'bold', textAlign: 'center', wordBreak: 'break-word', maxWidth: '54px', overflow: 'visible', userSelect: 'none', WebkitUserSelect: 'none', pointerEvents: 'none' }}>{skill.vocab.pinyin}</span>
                    </button>
                    {/* Charge ring indicator — CSS animated from 0 to full over 600ms */}
                    {isCharging && (
                      <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 60 60">
                        <circle
                          cx="30" cy="30" r="27"
                          fill="none"
                          stroke="#fff"
                          strokeWidth="3"
                          strokeDasharray="170"
                          strokeDashoffset="170"
                          strokeLinecap="round"
                          opacity="0.9"
                          style={{ animation: 'chargeRing 0.6s linear forwards' }}
                        />
                      </svg>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Voice push-to-talk button (right side, below HUD bar) — hold to speak */}
          <button
            className={`absolute pointer-events-auto w-11 h-11 rounded-full flex items-center justify-center border-2 ${voiceHeld ? 'bg-green-700/80 border-green-400/60 animate-pulse' : 'bg-black/60 border-white/20'}`}
            style={{ top: '60px', right: 'calc(8px + env(safe-area-inset-right, 0px))', padding: 0, fontSize: '20px', lineHeight: 1, userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
            onTouchStart={(e) => { e.preventDefault(); startVoiceRecognition(); playSound('scroll_collect'); }}
            onTouchEnd={(e) => { e.preventDefault(); stopVoiceRecognition(); }}
            onTouchCancel={(e) => { e.preventDefault(); stopVoiceRecognition(); }}
            onContextMenu={(e) => e.preventDefault()}
          >
            🎤
          </button>
        </div>
      )}

      {/* Unified notification stack — top-left under HP bar */}
      {(scrollBanners.length > 0 || dialogueCapture) && (
        <div className="absolute flex flex-col gap-0.5 pointer-events-none z-20" style={{ left: 'calc(8px + env(safe-area-inset-left, 0px))', top: '48px' }}>
          {scrollBanners.map((banner) => {
            const isNew = banner.isNew;
            const accent = isNew ? 'border-green-500' : 'border-blue-500';
            const highlight = isNew ? 'text-green-400' : 'text-blue-400';
            return (
              <div key={banner.id} className={`bg-black/80 ${accent} rounded px-2 py-0.5 flex items-center gap-2 w-[180px]`} style={{ animation: 'fadeInUp 0.2s ease-out', borderLeftWidth: '3px', borderLeftStyle: 'solid' }}>
                <span className={`text-white font-bold shrink-0 ${banner.hanzi.length <= 2 ? 'text-base' : 'text-sm'}`}>{banner.hanzi}</span>
                <div className="min-w-0">
                  <div className="flex items-baseline gap-1">
                    <span className={`${highlight} text-[10px] font-bold`}>{banner.pinyin}</span>
                    <span className={`${highlight} text-[7px] uppercase opacity-50`}>{isNew ? 'NEW' : 'REVIEW'}</span>
                  </div>
                  <p className="text-stone-400 text-[8px] truncate">{banner.english}</p>
                </div>
              </div>
            );
          })}
          {dialogueCapture && (
            <div key={dialogueCapture.key} className="bg-black/80 border-amber-500 rounded px-2 py-1 w-[180px]" style={{ animation: 'fadeInUp 0.2s ease-out', borderLeftWidth: '3px', borderLeftStyle: 'solid' }}>
              <div className="text-white font-bold text-sm leading-snug">{dialogueCapture.hanzi}</div>
              <div className="flex items-baseline gap-1">
                <span className="text-amber-400 text-[10px] font-bold">{dialogueCapture.pinyin}</span>
                {dialogueCapture.isNew && <span className="text-amber-400 text-[7px] uppercase opacity-50">NEW</span>}
              </div>
              <div className="text-stone-400 text-[8px]">{dialogueCapture.english}</div>
            </div>
          )}
        </div>
      )}

      {/* Endless mode wave transition overlay */}
      {waveTransition && (
        <div className="absolute inset-0 flex flex-col items-center justify-center z-50 pointer-events-none" style={{ background: 'rgba(0,0,0,0.6)' }}>
          <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
            <div className="rounded-full bg-purple-500/40" style={{ width: '120px', height: '120px', animation: 'wavePulse 1.2s ease-out forwards' }} />
          </div>
          <div className="absolute inset-0 flex items-center justify-center overflow-hidden" style={{ animationDelay: '0.3s' }}>
            <div className="rounded-full bg-purple-400/30" style={{ width: '120px', height: '120px', animation: 'wavePulse 1.2s ease-out 0.3s forwards' }} />
          </div>
          <h2 className="text-3xl md:text-5xl font-bold text-purple-300 z-10" style={{ textShadow: '0 0 30px rgba(168,85,247,0.8)', animation: 'fadeInUp 0.4s ease-out' }}>
            Wave {waveTransition.wave}
          </h2>
          <p className="text-purple-200 text-sm mt-2 z-10" style={{ animation: 'fadeInUp 0.4s ease-out 0.2s both' }}>New skills incoming...</p>
        </div>
      )}

      {/* Tutorial hint overlay — top center */}
      {tutorialHint && (
        <div className="absolute inset-x-0 flex justify-center pointer-events-none z-40" style={{ top: '12%' }}>
          <div
            className="px-4 py-2 rounded-lg text-center max-w-xs"
            style={{
              background: 'rgba(0,0,0,0.8)',
              border: '1px solid rgba(200,160,80,0.3)',
              animation: 'fadeInUp 0.4s ease-out',
            }}
          >
            <p style={{ color: '#d4c4a0', fontSize: '12px', lineHeight: '1.5', letterSpacing: '0.02em' }}>
              {tutorialHint}
            </p>
          </div>
        </div>
      )}

      {/* UI fade overlay — synced to screenFade via ref for zero re-renders */}
      <div ref={uiFadeRef} className="absolute inset-0 pointer-events-none z-[60]" style={{ background: '#000', opacity: 0 }} />
    </div>
  );
}
