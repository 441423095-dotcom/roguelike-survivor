# -*- coding: utf-8 -*-
"""拼装 v35 成品 HTML 与调试副本。"""
import json

head = open('/tmp/shell5_head.html', encoding='utf-8').read()
assets = json.load(open('/tmp/assets_v36.json', encoding='utf-8'))
app = open('/tmp/app5.js', encoding='utf-8').read()

# 基础语法/注入自检
assert '__DBG' not in app
for bad in ['essere', 'დახურვა', '很正常', '裁决']:
    assert bad not in app, bad

js_assets = 'window.__ASSETS__ = ' + json.dumps(assets, ensure_ascii=False, separators=(',', ':'))
out = head + '<script>' + js_assets + '</script>\n<script>\n' + app + '\n</script>\n</body>\n</html>\n'
open('/workspace/忍村杂货铺.html', 'w', encoding='utf-8').write(out)

hook = ("\nwindow.__DBG = {get hero(){return hero;},get cave(){return cave;},get customers(){return customers;},"
        "set customers(v){customers = v;},get emo(){return emo;},get scene(){return scene;},get S(){return S;},"
        "get time(){return time;},get ready(){return ready;},get shopOpen(){return shopOpen;},"
        "get parts(){return parts;},get floaters(){return floaters;},startCave,startWave,spawnEnemy,spawnBoss,"
        "killEnemy,killBoss,serveCustomer,collectCash,drawMonster,drawBossSprite,refreshHud,hurtPlayer,openShop,endDay,heroInShop,get toast(){return toast;},get shopOpen2(){return shopOpen;},NPC_IMG,NPC_FRAME_KEYS,NPC_BACK_KEYS,NPC_WALK_SEQ,NPC_H,HERO_H,CHAR_ASPECT,CHAR_W,CHAR_H,HERO_STEP,NPC_DEFS,NPC_KEYS,MAX_CUSTOMERS_ONSCREEN,MAX_PARTS,MON,MON_W,BGM_VOL,SFX_GAIN,spawnWalker,burst,pxBurst,dustBurst,floatText,coinBurst,get coinsFx(){return coinsFx;},get flyIcons(){return flyIcons;},get walk(){return WALK_IMG;},get campBgReady(){return !!campBgCv;},get loadCacheSize(){return LOAD_CACHE.size;},get bgmVol(){return BGM_VOL;},EK,FLOORS,get shopOpen3(){return shopOpen;},endCave,closeModal,get shopLv(){return S.shopLv;},get CUR_LV(){return CUR_LV;},get BLOCKERS(){return BLOCKERS;},get SHOP_LV_DEFS(){return SHOP_LV_DEFS;},openComm,deliverComm,startShopUpgradeFx,get shopFx(){return shopFx;},applyShopLevel,get comm(){return S.comm;},get slots(){return SLOTS;},get blockers(){return BLOCKERS;},get heroStep(){return HERO_STEP;},get walkFrame(){return hero.walkFrame;},get enemies(){return cave.enemies;},get boss(){return cave.boss;},get drops(){return cave.drops;},get banner(){return cave.banner;},buildWave,get waves(){return cave.wave;},run,AUGS,NINJA,NINJA_BB,NINJA_FR,NINJA_IMG,applyAug,openAugModal,openChest,get fxs(){return cave.fxs;},get chests(){return cave.chests;},get augBar(){return run.taken;},joy,hero,IMG,MATS,isUnlocked,openRecipe,closeRecipe,RECIPES,NINJA_BB,enterCave,openFloorModal,beginDive,openShelfBin,shelfPut,shelfTake,shelfPutAll,shelfUsed,shelfCap,BOSS_T,get clones(){return cave.clones;},get poisons(){return cave.poisons;},get walls(){return cave.walls;},get chains(){return cave.chains;},get leech(){return cave.leech;},get changing(){return changing;},ST,get forgeSparks(){return forgeSparks;},get forgeFlash(){return forgeFlash;},get rareFx(){return rareFx;},shelfPerfectCount,shelfEntries,get shelfFx(){return shelfFx;},toggleSfx,SFX,get bgmMode(){return bgmMode;},sleepNextDay,NPC_SIDE_K,get night(){return S.night;},get modalKind(){return modalKind;},REAL_BGM,REAL_SFX,get bgmEl(){return bgmEl;},get bgmEls(){return bgmEls;},playSample,SFX,get bgmFade(){return bgmFade;},get hintHideT(){return hintHideT;},hintSeen,get bossDrumT(){return bossDrumT;},drawCoinCash,get piles(){return S.pile;},TALENTS,talentLv,hasTalent,TALENT_MAX,openTalent,renderTalentModal,talentTreeState,talentNodeOpen,canBuyNextTalent,autoShelfOne,autoForgeLow,updateHelpers,get helperAnim(){return helperAnim;},get helperT(){return helperT;},HELPER_DEFS,helperPos,floorTalentLock,get stopChance(){return stopChance;},caveLimit,tryCraft,shelfCap,openTalent,get talentView(){return talentView;},talentNodeOpen,canBuyNextTalent,talentNeighbors,genComm,ensureComm,openComm,get speech(){return speech;},sayLine,stopChance,get recipeEls(){return recipeEls;},refreshRecipe,openRecipe,get recipeOpen(){return recipeOpen;},startCave,drawTalentTree,get speechCd(){return speechCd;},TALENT_EDGES,TALENT_ROOT,talentCost,TALENT_DEPTH,openShopUpgrade,renderShopUpgradeModal,shopUpgradeReady,isMarketDay,get shopFx(){return shopFx;},shelfEntries,shelfUsed,startShopUpgradeFx,get shopOpen(){return shopOpen;},updateTalentInfo,get modalKind2(){return modalKind;},genCaveRooms,enterCaveRoom,ROOM_R,CAVE_THEMES,WEAPONS,openWeaponModal,chooseWeapon,roomShape,roomBounds,roomIn,doorPos,drawCaveDoor,doorSprite,bossVolleyFire,bossVolleyPoison,bossRingVolley,bossSummon,caveMatCap,pickAugForWeapon,dropMat,gainMat,CAVE_ITEMS,stopChance,openCaveShop,openAltarModal,giveChestRoom,buildRoomWave,roomClear,breakObstacle,nextFloorMat,get rooms(){return cave.rooms;},get room(){return cave.room;},get roomIdx(){return cave.roomIdx;},get obstacles(){return cave.obstacles;},get loot(){return cave.loot;},commNeedHave,commExpired,caveRoomCount,CAVE_ITEMS,genRoomObstacles,breakObstacle,damageObstacle,roomLabel,drawCave,drawCaveRoomStage,drawCaveRoomProps,drawCaveMinimap,get ctx(){return ctx;},FLOORS};\n")
dbg = out.replace('boot();\n})();', hook + 'boot();\n})();')
assert '__DBG' in dbg
open('/tmp/dbg16.html', 'w', encoding='utf-8').write(dbg)

print('final bytes', len(out), 'dbg', len(dbg))
print('npcs', len(assets['npcs']), 'keys', list(assets.keys()))
