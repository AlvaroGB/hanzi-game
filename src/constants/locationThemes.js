// ============================================================
// STAGE LOCATION THEMES - Different Chinese landscapes
// ============================================================
const LOCATION_THEMES = [
  // Theme 0: Classic mountain landscape (guilin-style) - 3 layers, well-spaced
  {
    name: '桂林山水',
    namePy: 'Guìlín Shānshuǐ',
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
    namePy: 'Qiūlín Hóngyè',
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
    namePy: 'Shuǐxiāng Gǔzhèn',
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
    namePy: 'Xuěshān Shèngjìng',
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
    namePy: 'Sīlù Lǜzhōu',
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
    namePy: 'Yuèyè Qīnghuī',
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

export { LOCATION_THEMES, getLocationTheme };
