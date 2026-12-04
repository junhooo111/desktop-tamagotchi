/**
 * Electron 메인 프로세스.
 * 투명한 창 하나에 펫을 띄우고, 창을 움직여 화면을 돌아다니게 한다.
 * 규칙(성장·행동·저장)은 순수 모듈에 있고, 여기서는 창·메뉴·IPC·마우스 위치만 다룬다.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BrowserWindow, Menu, Notification, Tray, app, clipboard, dialog, ipcMain, nativeImage, safeStorage, screen, shell } from 'electron';
import electronUpdater from 'electron-updater';
import { SnapshotFeed, mergeScans } from '../inspect/feed.js';
import { scanLocalPages, type Finding } from '../inspect/scan.js';
import { renderProfileCard } from '../shared/card.js';
import { planShownPet } from '../shared/shown-pet.js';
import { NO_LOOK, lookFromSettings } from '../shared/pet-look.js';
import { pickCardPet } from '../shared/card-pick.js';
import { BACKEND, cardMarkdown } from '../shared/backend.js';
import { AccountSync, backupLocal, type Choice, type ConflictInfo } from './account-sync.js';
import { awayLook, mergeReturn, returnFromView, returnText, type SittingReturn } from '../shared/sitting-return.js';
import { clearPending, loadPending, savePending } from './sitting-return-store.js';
import { ServerGame, applyServerPull, friendlyError, mirrorCollection, type CompanionInfo, type FriendRow, type GameEvent, type Grant, type MissionKind, type ServerState } from './server-game.js';
import { createCompanion } from './companion.js';
import { createErrorReporter, sendErrorItems } from './error-report.js';
import { createMissions } from './missions.js';
import { createNotifier } from './notifier.js';
import { SeenStore } from './seen-store.js';
import { AUTH_SCHEME, AuthService, EncryptedFileStorage } from './auth.js';
import { applyEvent, buildCodex, emptyGrowth, localDay, type Growth, type GrowthEvent } from '../shared/growth.js';
import { LESSONS, RULE_IDS, type RuleId } from '../shared/lessons.js';
import { noticeOf } from '../shared/notice.js';
import type { NoticeMessage } from '../shared/view.js';
import { QUIZZES } from '../shared/quizzes.js';
import { addIgnored, buildResults, isMuted, visibleFindings } from '../shared/results.js';
import { DEFAULT_SETTINGS, sanitizePetName, sanitizeSettings, tipIntervalMs, type Settings } from '../shared/settings.js';
import { TIP_PENDING_MS, pickTip, shouldOfferTip, tipText, type Tip } from '../shared/tips.js';
import { resolveLang, type Lang } from '../shared/i18n.js';
import { randomUUID } from 'node:crypto';
import { nameEn, toEnglish } from '../shared/en-text.js';
import { lessonFor, quizFor } from '../shared/lessons-en.js';
import { BUBBLE_GAP, TIP_BUBBLE, WINDOW, bubbleShift, hangRoom, petPixelSize } from '../shared/layout.js';
import {
  LEARN_XP,
  QUIZ_BONUS,
  applyElapsed,
  afterPoop,
  canStroll,
  createPet,
  effectiveStage,
  finishStroll,
  isDisplayStage,
  isDirty,
  wash,
  feed,
  gainXp,
  learn,
  levelOf,
  moodOf,
  play,
  stageOf,
  statusText,
  touch,
  type ActionResult,
  type PetState,
} from '../shared/pet.js';
import { ACCESSORIES, COMMON_SPECIES, SPECIES, VARIANTS, frameToRgba, getSpecies, isAccessory, isHiddenSpecies, isSpeciesId, isVariant, spriteSet, type Accessory, type Effect, type Neck, type SpeciesId, type Variant } from '../shared/species.js';
import {
  ACCESSORY_NAMES,
  GACHA_ACCESSORIES,
  VARIANT_NAMES,
  accessoryUnlocked,
  neckUnlocked,
  propUnlocked,
  effectUnlocked,
  allowedPatch,
  buildWardrobe,
  rewardText,
  rewardsFor,
  variantUnlocked,
  type Extra,
  type WardrobePatch,
} from '../shared/wardrobe.js';
import {
  activeOwned,
  bestOf,
  buildCollectionView,
  claimCare,
  addUptime,
  claimDaily,
  claimUpdateGift,
  updateGiftFor,
  levelRewards,
  migrateCollection,
  ownedIds,
  seenIds,
  pullCosmetic,
  pullSpecies,
  renamePet,
  setLocked,
  setPetLook,
  switchActive,
  syncActive,
  type Collection,
} from '../shared/collection.js';
import { RARITIES, isRarity } from '../shared/rarity.js';
import type { CosmeticProgress } from '../shared/growth.js';
import { cosmeticCollection } from '../shared/wardrobe.js';
import { BACKGROUND_PRICE, DEFAULT_BACKGROUND, isCardBackground, type BackgroundsView } from '../shared/card-scenes.js';
import { COSMETIC_ITEMS, cosmeticRarity, type CosmeticKind } from '../shared/cosmetics.js';
import { cosmeticName } from '../shared/cosmetic-names.js';
import { isEffect, isNeck } from '../shared/art/extras.js';
import { isProp, type Prop } from '../shared/art/props.js';
import { loadCollection, saveCollection } from './collection-store.js';
import type { PetView, TipBubble } from '../shared/view.js';
import { debugProfileDir, findBrowser, launchArgs, type BrowserEnv } from './browser.js';
import { startDemoServer, type DemoServer } from './demo-server.js';
import {
  canInspect,
  carry,
  createBehavior,
  drop,
  endAlert,
  goInspect,
  callToSpot,
  clearHome,
  isOccupied,
  isStrolling,
  react,
  resize,
  setHome,
  startPoop,
  startStroll,
  cancelStroll,
  startWash,
  step,
  trigger,
  wake,
  type BehaviorState,
  type StepContext,
  type Trigger,
} from './behavior.js';
import { FEED_PORT_DEFAULT, startFeedServer, type FeedServer } from './feed-server.js';
import { COUPON_MAX_USE } from '../shared/fusion.js';
import { signaturesOf } from '../shared/signatures.js';
import { traitsOf } from '../shared/traits.js';
import { petTargetFor } from './inspect-target.js';
import { loadGrowth, saveGrowth } from './growth-store.js';
import { loadSettings, saveSettings } from './settings-store.js';
import { newsLocal, newsText, pickNews, type NewsItem } from '../shared/news.js';
import { toNativeTemplate, type MenuItem, type MenuModel, type NativeItem } from '../shared/menu.js';
import { buildStatus } from '../shared/status.js';
import { FRIEND_GIFT_XP, giftSentText } from '../shared/friend-gift.js';
import { BASE_PACK, packOfSpecies, type PackChoice } from '../shared/packs.js';
import { WAVE_PAD, habitatOf, isWet, poolRect, type WaterRect } from '../shared/water.js';
import { addPull, historyRows } from '../shared/pull-history.js';
import { passiveOf } from '../shared/passive.js';
import { PET_SITTING_ENABLED, diffSittings, elapsedText, eventText, isOpen, rewardReady, type CareKind, type SittingStatus, type SittingView } from '../shared/sitting.js';
import { GIFT_LIFE_MS, GIFT_WINDOW, friendGiftArrival, friendGiftOpened, giftHtml, giftSpot, giftText, nextGiftDelayMs, offerGift, rollGift } from '../shared/gift.js';
import { POOP_LIFE_MS, POOP_SIZE, poopHtml } from '../shared/poop.js';
import { fetchNews, loadSeen, saveSeen } from './news.js';
import { createMacUpdater } from './mac-updater-node.js';
import type { MacAutoUpdater } from './mac-updater.js';
import { UPDATE_EVERY_MS, UPDATE_FIRST_CHECK_MS, UPDATE_REMIND_MS, UpdateController, type AutoUpdaterLike } from './updater.js';
import {
  confirm,
  detectFixes,
  emptyProgress,
  loadProgress,
  markFixed,
  markTipSeen,
  pendingFindings,
  prune,
  saveProgress,
  snooze,
  type Progress,
} from './progress.js';
import { loadPet, savePet } from './store.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.join(here, '..', '..');
const SMOKE = process.argv.includes('--smoke');

const TICK_MS = 33;
const SAVE_MS = 30_000;
const HUNGRY_NOTICE_MS = 5 * 60_000;
/** 마우스가 이 거리 이상 움직여야 "움직였다"고 본다 */
const CURSOR_MOVE_PX = 3;
/** 크롬 원격 디버깅 포트. 환경 변수 PET_CDP_PORT 로 바꿀 수 있다. */
const CDP_PORT = Number(process.env['PET_CDP_PORT'] ?? 9222);
/** 브라우저 확장이 검사 결과를 보내는 로컬 포트(127.0.0.1 전용). 환경 변수 PET_FEED_PORT 로 바꿀 수 있다. */
const FEED_PORT = Number(process.env['PET_FEED_PORT'] ?? FEED_PORT_DEFAULT);
/** 문제를 찾아 알린 뒤 다음 문제를 알리기까지 최소 간격 */
const INSPECT_GAP_MS = 30_000;
const STATUS_OFF_KO = '검사: 연결 안 됨 (크롬 확장을 켜고 localhost 페이지를 여세요)';
const STATUS_OFF_EN = 'Inspection: not connected (turn on the Chrome extension and open a localhost page)';
const CARD_SIZE = { width: 380, height: 600 } as const;
/** 검사 체험용 시험 페이지 서버 포트 */
const DEMO_PORT = Number(process.env['PET_DEMO_PORT'] ?? 5199);

if (SMOKE) {
  // 스모크 실행은 사용자의 실제 저장 파일을 건드리지 않는다.
  app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'pet-smoke-')));
} else {
  // 개발 실행과 설치본이 같은 저장 폴더를 쓰도록 이름을 고정한다(설치본의 표시 이름이 달라도 저장이 갈라지지 않게).
  app.setPath('userData', path.join(app.getPath('appData'), 'desktop-tamagotchi'));
}

let win: BrowserWindow | null = null;
/** 연못 물 창(물과 상관있는 동물을 키울 때만 있다)과 지금 놓인 연못 자리 */
let waterWin: BrowserWindow | null = null;
let currentPool: WaterRect | null = null;
let tray: Tray | null = null;
let demoServer: DemoServer | null = null;
let pet: PetState;
let behavior: BehaviorState;
let petSize = 0;
let drag: { offsetX: number; offsetY: number } | null = null;
let lastCursor = { x: 0, y: 0 };
let lastCursorMoveAt = Date.now();
let lastSentKey = '';
let lastHungryNoticeAt = 0;
let savePath = '';

// 검사 상태: 찾은 문제 대기열, 지금 알리는 문제, 학습 진행도
let progress: Progress = emptyProgress();
let progressPath = '';
/** 브라우저 확장이 보낸 검사 결과 */
const extensionFeed = new SnapshotFeed();
let feedServer: FeedServer | null = null;
/** 사용자 설정(설정 창에서 바꾸면 바로 적용·저장한다) */
let settings: Settings = { ...DEFAULT_SETTINGS };
/** GitHub 로그인(Supabase). 서버 주소가 비어 있으면 꺼진 채로 둔다. */
let auth: AuthService | null = null;
/** 로그인한 계정과 이 PC의 저장 파일을 맞춘다(첫 로그인 때 기존 진행을 올리고, 다른 PC에서는 받아 온다). */
let accountSync: AccountSync | null = null;
/** 로그인하면 뽑기·뽑기권·컬렉션은 서버가 기준이다(로그인하지 않으면 지금처럼 로컬). */
let serverGame: ServerGame | null = null;
const serverOn = (): boolean => Boolean(auth?.user && serverGame?.ready);
let settingsPath = '';
let settingsWin: BrowserWindow | null = null;
let scanTimer: ReturnType<typeof setInterval> | undefined;
/** 자동 업데이트(설치본에서만 만든다) */
let updates: UpdateController | null = null;
let macUpdater: MacAutoUpdater | null = null;
/** 성장 기록: 연속 사용·업적·도감 */
let growth: Growth = emptyGrowth();
let growthPath = '';
/** 가진 동물 목록·뽑기권(지금 키우는 동물은 이 중 하나) */
let collection: Collection;
let collectionPath = '';
let collectionWin: BrowserWindow | null = null;
let petsWin: BrowserWindow | null = null;
let fusionWin: BrowserWindow | null = null;
let growthWin: BrowserWindow | null = null;
let newsPath = '';
/** 마지막으로 가져온 공지(메뉴에 보여 준다) */
let newsItems: NewsItem[] = [];
let codexWin: BrowserWindow | null = null;
/** 가장 최근 검사에서 찾은 모든 문제(꺼 둔 규칙·무시한 문제 포함). 검사 결과 창이 보여 준다. */
let lastFindings: Finding[] = [];
let lastConnected = false;
let resultsWin: BrowserWindow | null = null;
let wardrobeWin: BrowserWindow | null = null;
let queue: Finding[] = [];
let active: Finding | null = null;
/** 마지막으로 알린 문제. 말풍선이 사라진 뒤에도 기억해 두었다가, 펫에 마우스를 올리면 다시 보여 준다. */
let notice: Finding | null = null;
let announcedKey = '';
let lastInspectAt = 0;
let scanning = false;
let scanStatus = STATUS_OFF_KO;
let cardWin: BrowserWindow | null = null;

// FE 지식: 펫 위 말풍선으로 보여 주고 사용자가 확인하기를 기다리는 지식
let pendingTip: { tip: Tip; until: number } | null = null;

/** 지금 쓸 언어: 설정이 auto 면 이 PC 의 언어·지역을 따른다. */
function currentLang(): Lang {
  return resolveLang(settings.language, app.getLocale(), app.getLocaleCountryCode());
}

/** 언어에 맞는 문구를 고른다(ko, en). */
const L = (ko: string, en: string): string => (currentLang() === 'en' ? en : ko);
let lastTipAt = Date.now();
/** 지식 말풍선이 화면 밖으로 잘리지 않도록 옆으로 미는 거리 */
let tipShift = 0;

/** 처음 시작할 때 받는 동물(히든·다른 팩 동물은 나오지 않는다) */
const randomSpecies = (): SpeciesId => {
  const starters = COMMON_SPECIES.filter((s) => packOfSpecies(s.id) === BASE_PACK);
  const pick = starters[Math.floor(Math.random() * starters.length)];
  return (pick ?? SPECIES[0]!).id;
};

// ---- 익명 오류 수집(설정에서 켠 사람만, 오류 종류와 횟수만; 구현은 error-report.ts) ----
const errorReporter = createErrorReporter({
  enabled: () => settings.errorReports,
  send: (items) => sendErrorItems(process.env.PET_SUPABASE_URL ?? BACKEND.url, process.env.PET_SUPABASE_ANON_KEY ?? BACKEND.anonKey, app.getVersion(), process.platform, items),
});
// 감시만 한다: 기본 동작(오류 창·종료)을 바꾸지 않는다.
process.on('uncaughtExceptionMonitor', () => errorReporter.record('crash_main'));
process.on('unhandledRejection', (reason) => {
  console.error('처리되지 않은 거절', reason); // 리스너를 달면 기본 경고가 사라지므로 직접 남긴다
  errorReporter.record('unhandled_rejection');
});
app.on('render-process-gone', (_e, _wc, details) => errorReporter.record(`renderer_gone:${details.reason}`));
app.on('child-process-gone', (_e, details) => errorReporter.record(`child_gone:${details.type}:${details.reason}`));

// ---- 일일 미션(구현은 missions.ts) ----
const missionBoard = createMissions({
  game: () => serverGame,
  serverOn: () => serverOn(),
  say: (t) => say(t),
  L,
  applyServerState: () => {
    if (!serverGame?.state) return;
    mirrorServer(serverGame.state);
    saveCollectionSafe();
    refreshCollection();
  },
});
const missionReport = (kind: MissionKind): void => void missionBoard.report(kind);
const loadMissions = (): Promise<void> => missionBoard.load();

// ---- 친구 펫 동행(구현은 companion.ts) ----
const companionMate = createCompanion({
  game: () => serverGame,
  serverOn: () => serverOn(),
  enabled: () => settings.showCompanion,
  sendView: () => sendView(),
  gainPetXp: (xp) => {
    const gained = gainXp(applyElapsedInPlace(), xp);
    pet = gained.pet;
    persist();
    updateTray();
    sendView();
    return gained.note;
  },
  onTogether: () => missionReport('social'),
  say: (t) => say(t),
  L,
});
const refreshCompanion = (): Promise<void> => companionMate.refresh();
const companionLoop = (): Promise<void> => companionMate.loop();

/** 펫 창이 물 덧칠을 그릴 정보(연못이 있을 때만). 창 위치는 placeWindow 와 같은 식이다. */
function waterView(): Pick<PetView, 'water' | 'wet' | 'waterBody'> {
  const pool = currentPool;
  if (!pool) return {};
  // 물에서 사는 동물이 연못을 나서 벽을 타거나 마우스에 매달릴 때는 자기 물방울을 두르고 다닌다(그동안은 그 물방울이 몸의 물이다)
  const outing =
    habitatOf(pet.speciesId) === 'water' &&
    (['climb', 'slip', 'hang'].includes(behavior.mode) || (['walk', 'run'].includes(behavior.mode) && (behavior.then === 'climb' || behavior.then === 'hang')));
  const winX = Math.round(behavior.x - (WINDOW.width - petSize) / 2);
  const winY = Math.round(behavior.y - (WINDOW.height - petSize));
  return {
    water: { x0: pool.x - winX, x1: pool.x + pool.width - winX, line: pool.y - winY, bottom: pool.y + pool.height - winY },
    wet: outing || isWet(pool, behavior.x, behavior.y, petSize),
    ...(outing ? { waterBody: 'bubble' as const } : {}),
  };
}

function currentView(): PetView {
  return {
    speciesId: pet.speciesId,
    stage: effectiveStage(stageOf(pet), settings.displayStage),
    level: levelOf(pet.xp),
    mood: moodOf(pet),
    mode: behavior.mode,
    surface: behavior.surface,
    dir: behavior.dir,
    play: behavior.play,
    since: behavior.since,
    bubbleShift: tipShift,
    scale: settings.petScale,
    variant: settings.variant,
    accessory: settings.accessory,
    neck: settings.neck,
    effect: settings.effect,
    prop: settings.prop,
    dirty: isDirty(pet),
    ...waterView(),
    ...(awaySitting() ? { away: { who: awaySitting()?.sitter_login ?? '' } } : {}),
    ...(companionMate.view() ? { companion: companionMate.view() } : {}),
  };
}

// ---- FE 지식 말풍선 ----

function tipPayload(tip: Tip): TipBubble {
  const text = tipText(tip, currentLang());
  return { title: text.title, body: text.body, code: text.code, xp: LEARN_XP.tip };
}

function sendTip(): void {
  if (win && !win.isDestroyed()) win.webContents.send('pet:tip', pendingTip ? tipPayload(pendingTip.tip) : null);
}

/** 펫 머리 위 말풍선에 FE 지식을 띄운다. 직접 요청(menu)이면 위쪽에 자리가 없을 때 펫을 아래로 떨어뜨린다. */
function offerTip(now: number, requested = false): void {
  if (pendingTip) return;
  if (requested && !roomAboveForTip()) behavior = drop(behavior, now);
  pendingTip = { tip: pickTip(progress.tipsSeen, Math.random), until: now + TIP_PENDING_MS };
  lastTipAt = now;
  sendTip();
}

/**
 * 배움(카드 확인·퀴즈 보너스·문제 고침·지식 읽기)을 서버에 알려 게임머니를 받는다(로그인했을 때만).
 * 양(확인 10·퀴즈 5·고침 20·지식 2)과 하루 상한(150)은 서버가 정하고, 이벤트 번호가 겹치면 한 번만 인정한다.
 * 연결이 없으면 이번 보상은 건너뛴다(작은 양이라 대기열을 두지 않는다).
 */
function earnLearningCoins(kinds: Array<'confirm' | 'quiz_bonus' | 'fixed' | 'tip'>): void {
  const game = serverGame;
  if (!serverOn() || !game || kinds.length === 0) return;
  void game.reportLearning(kinds.slice(0, 50).map((kind) => ({ id: randomUUID(), kind }))).then((r) => {
    if (r && r.granted > 0) setTimeout(() => say(L(`💰 배움 덕분에 게임머니 +${r.granted}`, `💰 Game money +${r.granted} for learning`)), 3_000);
  });
}

/** 말풍선의 `확인`: 읽은 지식이어도(모두 읽은 뒤에도) 확인할 때마다 경험치와 게임머니를 주고, 말풍선을 지운다. */
function confirmTip(): void {
  const current = pendingTip;
  if (!current) return;
  const firstRead = !progress.tipsSeen.includes(current.tip.id);
  missionReport('learn');
  const result = learn(applyElapsedInPlace(), 'tip');
  pet = result.pet;
  say(result.message);
  earnLearningCoins(['tip']);
  persist();
  updateTray();
  progress = markTipSeen(progress, current.tip.id);
  persistProgress();
  if (firstRead) recordGrowth({ kind: 'tip' });
  pendingTip = null;
  sendTip();
}

function roomAboveForTip(): boolean {
  const area = screen.getDisplayNearestPoint({ x: Math.round(behavior.x), y: Math.round(behavior.y) }).workArea;
  return behavior.y - (TIP_BUBBLE.maxHeight + BUBBLE_GAP) >= area.y;
}

/** 지식 말풍선이 있으면, 화면 가장자리에서 잘리지 않도록 옆으로 밀 거리를 계산한다. */
function computeTipShift(): number {
  if (!pendingTip) return 0;
  const area = screen.getDisplayNearestPoint({ x: Math.round(behavior.x), y: Math.round(behavior.y) }).workArea;
  return bubbleShift(behavior.x + petSize / 2, TIP_BUBBLE.width, area.x, area.x + area.width);
}

function sendView(force = false): void {
  keepEggWhenNoPet();
  if (!win || win.isDestroyed()) return;
  const view = currentView();
  const key = JSON.stringify(view);
  if (!force && key === lastSentKey) return;
  lastSentKey = key;
  win.webContents.send('pet:view', view);
}

/** 렌더러에 기억할 문제를 알린다. show 면 바로 띄우고, 아니면 hover 때만 나온다. null 이면 지운다. */
function setNotice(finding: Finding | null, show: boolean): void {
  notice = finding;
  if (!win || win.isDestroyed()) return;
  const message: NoticeMessage = { notice: finding ? noticeOf(finding, currentLang()) : null, show };
  win.webContents.send('pet:notice', message);
}

/** 상태 보기: 이름·레벨(등급 색)과 배부름·기분·청결 막대를 말풍선으로 띄운다. */
function showStatus(): void {
  if (!win || win.isDestroyed()) return;
  win.webContents.send('pet:status', buildStatus(applyElapsedInPlace(), settings.petName, settings.displayStage));
}

function say(text: string): void {
  if (text && win && !win.isDestroyed()) win.webContents.send('pet:say', currentLang() === 'en' ? toEnglish(text) : text);
}

/** 화면에 나와 있는 펫이 컬렉션의 어느 개체인가. 빈 문자열이면 가진 동물이 없어서 알 자리표시자를 보여 주는 중이다. */
let shownPetId = '';

/** 화면에 나와 있는 펫이 지금 입은 꾸미기를 그 개체에 기억시킨다(동물을 바꿔도 마리마다 자기 꾸미기를 유지한다). */
function saveActiveLook(): void {
  if (collectionPath && shownPetId && collection.pets[shownPetId]) collection = setPetLook(collection, shownPetId, lookFromSettings(settings));
}

/** 가진 동물이 하나도 없을 때(마지막 한 마리까지 팔거나 조합·먹이기에 쓴 뒤) 화면에 보여 주는 알. 컬렉션에는 없고 경험치 0 이라 돌보기는 모두 거절된다. */
function eggPlaceholder(now: number): PetState {
  return createPet('cat', now);
}

/** 가진 동물이 없는 동안 자리표시자 알이 경험치를 받아 부화(다른 동물이 생겨남)하지 않게 되돌린다. */
function keepEggWhenNoPet(): void {
  if (collectionPath && !activeOwned(collection) && pet.xp !== 0) pet = eggPlaceholder(Date.now());
}

/**
 * 컬렉션의 키우는 동물과 화면의 펫을 맞춘다. 키우던 동물이 팔리거나 조합·먹이기에 쓰여 사라졌을 때, 서버가 키우는 동물을 바꿨을 때,
 * 가진 동물이 없다가 새로 생겼을 때 부른다. 같은 개체면 화면의 살아 있는 상태를 그대로 둔다.
 */
function adoptActivePet(): void {
  const plan = planShownPet(collection, shownPetId, pet);
  if (plan.kind === 'keep') return;
  saveActiveLook(); // 떠나는 동물이 아직 있으면 그 동물의 꾸미기를 먼저 저장한다
  if (plan.kind === 'rename') {
    shownPetId = plan.shownId;
    return;
  }
  if (plan.kind === 'egg') {
    pet = eggPlaceholder(Date.now());
    shownPetId = '';
    applySettings({ petName: '', displayStage: 'auto', ...NO_LOOK });
    say(L('키우는 동물이 없어요. 뽑기나 경매장에서 새 동물을 만나 보세요', 'You have no animal now. Meet a new one in the gacha or the auction house'));
    return;
  }
  shownPetId = plan.shownId;
  pet = { ...plan.owned.pet, lastTickAt: Date.now() };
  applySettings({ petName: plan.owned.name, displayStage: 'auto', ...(plan.owned.look ?? NO_LOOK) });
}

/** 서버 상태를 컬렉션에 반영하고, 키우는 동물이 달라졌으면 화면의 펫도 맞춘다. 반영 직전에 화면 펫의 최신 상태를 컬렉션에 먼저 적는다. */
function mirrorServer(state: ServerState): void {
  collection = syncActive(collection, applyElapsedInPlace(), settings.petName);
  collection = mirrorCollection(collection, state, Date.now());
  adoptActivePet();
  dropLostCosmetics(); // 가지지 않은(또는 잠긴) 꾸미기를 입고 있으면 벗긴다
  void syncEquipped();
}

const SERVER_PET_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let equipping = false;

/**
 * 이 PC 에서 키우는 동물을 서버의 "키우는 동물"로도 알린다. 친구의 "친구 펫 데리고 다니기"와 프로필 카드는 서버가 아는 키우는 동물을 보여 주는데,
 * 앱에서 동물을 바꿔도 알리지 않으면 친구 화면과 카드에는 예전 동물이 그대로 남는다. 동물을 바꿀 때와 서버 상태를 반영할 때마다 확인한다.
 */
async function syncEquipped(): Promise<void> {
  const game = serverGame;
  const id = collection.active;
  if (equipping || !serverOn() || !game?.state || !SERVER_PET_ID.test(id)) return;
  if (game.state.equippedPetId === id || !game.state.pets.some((p) => p.id === id)) return;
  equipping = true;
  try {
    if (await game.equipPet(id)) scheduleCardPush(); // 카드도 새 키우는 동물로 다시 올린다
  } catch (error) {
    console.error('키우는 동물을 서버에 알리지 못함', error);
  } finally {
    equipping = false;
  }
}

function persist(): void {
  keepEggWhenNoPet();
  try {
    savePet(savePath, pet);
  } catch (error) {
    console.error('저장 실패', error);
  }
  if (!collectionPath) return;
  // 컬렉션에 지금 동물의 상태를 반영하고, 레벨이 올랐으면 레벨 보상(뽑기권)을 준다.
  collection = syncActive(collection, pet, settings.petName);
  saveActiveLook();
  const reward = levelRewards(collection, collection.active);
  collection = reward.collection;
  if (reward.tickets > 0 && !serverAward('level', reward.tickets, reward.tickets, `${collection.active}:${reward.level}`, (g) => L(`레벨 ${reward.level} 보상! 뽑기권 +${g}장`, `Level ${reward.level} reward! +${g} ticket(s)`))) {
    announceTickets(L(`레벨 ${reward.level} 보상! 뽑기권 +${reward.tickets}장`, `Level ${reward.level} reward! +${reward.tickets} ticket(s)`));
  }
  saveCollectionSafe();
}

function saveCollectionSafe(): void {
  try {
    saveCollection(collectionPath, collection);
  } catch (error) {
    console.error('컬렉션 저장 실패', error);
  }
  refreshCollection();
}

/**
 * 로그인(서버 기준) 상태에서 앱이 로컬로 올린 뽑기권을 되돌리고, 서버에 획득을 보내 서버가 인정한 만큼만 받는다.
 * 서버에 닿지 않으면 대기열에 두었다가 다시 보낸다. 서버 기준이 아니면 아무것도 하지 않고 false 를 돌려준다(호출한 쪽이 로컬로 처리).
 */
function serverAward(kind: Grant['kind'], count: number, perCall: number, keyBase: string, text: (granted: number) => string): boolean {
  const game = serverGame;
  if (!serverOn() || !game || count <= 0) return false;
  collection = { ...collection, tickets: Math.max(0, collection.tickets - count) };
  saveCollectionSafe();
  void (async () => {
    let granted = 0;
    for (let i = 0; i < Math.ceil(count / perCall); i++) {
      const r = await game.grant({ kind, amount: Math.min(perCall, count - i * perCall), key: `${keyBase}:${i}` });
      if (r) {
        granted += r.granted;
        collection = { ...collection, tickets: r.tickets };
      }
    }
    saveCollectionSafe();
    if (granted > 0) announceTickets(text(granted));
  })();
  return true;
}

/** 뽑기권을 받았다고 알린다(방금 한 일의 말풍선이 지나간 뒤에). */
function announceTickets(text: string): void {
  setTimeout(() => say(`🎟 ${text}\n` + L(`메뉴의 '뽑기…'에서 뽑아 보세요 (보유 ${collection.tickets}장)`, `Pull in the menu's 'Gacha…' (you have ${collection.tickets})`)), 3_000);
}

// ---- 선물 상자: 하루 두세 번 펫이 선물을 가져온다(뽑기권·경험치·응가(꽝)) ----
let giftWin: BrowserWindow | null = null;
let giftTimer: ReturnType<typeof setTimeout> | undefined;
let nextGiftAt = 0;
/** 친구가 보낸 뽑기권 선물(보낸 사람 이름, 장당 한 개)이 상자를 기다리는 줄 */
let friendGiftQueue: string[] = [];
/** 지금 떠 있는 선물 상자가 친구의 선물이면 그 보낸 사람들(없으면 평소의 무작위 선물) */
let friendGiftNow: string[] | null = null;

/** 친구의 뽑기권 선물이 왔다: 펫이 화면 한가운데로 상자를 들고 온다. 이미 상자가 떠 있거나 알이면 차례를 기다린다. */
function offerFriendGift(froms: string[]): void {
  friendGiftQueue.push(...froms);
  maybeOpenFriendGift();
}

function maybeOpenFriendGift(): void {
  if (friendGiftQueue.length === 0 || (giftWin && !giftWin.isDestroyed()) || !collectionPath || stageOf(pet) === 'egg') return;
  friendGiftNow = friendGiftQueue.splice(0);
  openGiftBox();
}

function closeGift(): void {
  clearTimeout(giftTimer);
  if (!active && behavior.mode === 'alert') behavior = endAlert(behavior, Date.now());
  if (giftWin && !giftWin.isDestroyed()) giftWin.destroy();
  giftWin = null;
}

/** 선물 상자를 펫 옆(발 높이)에 붙인다. 펫이 움직이면 따라온다. */
function positionGift(): void {
  if (!giftWin || giftWin.isDestroyed()) return;
  giftWin.setPosition(Math.round(behavior.x + petSize * 0.85), Math.round(behavior.y + petSize - GIFT_WINDOW.height));
}

function openGiftBox(): void {
  closeGift();
  const w = new BrowserWindow({
    ...GIFT_WINDOW,
    x: 0,
    y: 0,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    hasShadow: false,
    skipTaskbar: true,
    focusable: false,
    show: false,
    webPreferences: { preload: path.join(projectRoot, 'static', 'gift-preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  w.setAlwaysOnTop(true, 'screen-saver');
  w.once('ready-to-show', () => {
    positionGift();
    w.showInactive();
  });
  void w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(giftHtml()));
  giftWin = w;
  positionGift();
  // 화면 한가운데로 뛰어와서 선물을 들고 기다린다(사용자가 알아채도록). 다른 일로 바쁘면 있던 자리에서 알린다.
  const now = Date.now();
  if (!drag && !cardWin && !active) {
    // 지금 보고 있는 모니터(마우스가 있는 모니터)의 한가운데로 온다. 하던 일은 멈춘다.
    const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
    const spot = giftSpot(area, petSize);
    behavior = callToSpot(behavior, stepContext(now, TICK_MS), spot.x, spot.y);
  }
  say(friendGiftNow ? L(friendGiftArrival(friendGiftNow), 'I brought a gift from a friend! 🎁 Click it') : L('선물을 가져왔어요! 🎁 눌러 보세요', 'I brought a gift! 🎁 Click it'));
  // 누르지 않으면 잠시 뒤 사라진다.
  giftTimer = setTimeout(() => {
    if (giftWin === w) {
      closeGift();
      if (friendGiftNow) {
        // 친구가 보낸 뽑기권은 이미 지갑에 들어 있다. 상자만 사라진 것이다.
        friendGiftNow = null;
        say(L('선물 상자는 사라졌지만, 친구가 보낸 뽑기권은 이미 지갑에 있어요 🎟️', 'The box is gone, but the ticket from your friend is already in your wallet 🎟️'));
      } else {
        say(L('선물 상자가 사라졌어요…', 'The gift box disappeared…'));
      }
      maybeOpenFriendGift();
    }
  }, GIFT_LIFE_MS);
}

/** 선물 상자를 눌렀다: 뽑기권·경험치·응가(꽝) 중 하나가 나온다. */
function resolveGift(): void {
  if (!giftWin) return;
  setTimeout(closeGift, 200); // 줄어들며 사라지는 연출이 끝난 뒤 창을 닫는다
  clearTimeout(giftTimer);
  if (friendGiftNow) {
    // 친구의 선물: 무작위로 뽑지 않는다. 뽑기권은 서버에서 이미 받았고, 상자는 보여 주기만 한다.
    const froms = friendGiftNow;
    friendGiftNow = null;
    behavior = react(behavior, 'happy', Date.now());
    say(L(friendGiftOpened(froms), `🎁 ${froms.length} ticket(s) from your friend were inside! Thank you 🎟️`));
    setTimeout(maybeOpenFriendGift, 1_000); // 줄 선 친구 선물이 더 있으면 이어서 가져온다
    return;
  }
  // 키우는 펫의 레벨 패시브(달인 Lv.30 +3%p, 신화 Lv.50 +3%p 더)가 뽑기권 확률에 더해진다
  const result = rollGift(Math.random, passiveOf(levelOf(applyElapsedInPlace().xp)).giftPoints);
  let note = '';
  if (result.kind === 'ticket') {
    collection = { ...collection, tickets: collection.tickets + result.tickets };
    saveCollectionSafe();
    serverAward('gift', result.tickets, 1, `gift:${Date.now()}`, (g) => L(`선물 상자에서 뽑기권 +${g}장!`, `+${g} ticket(s) from the gift box!`));
  } else if (result.kind === 'xp') {
    const gained = gainXp(applyElapsedInPlace(), result.xp);
    pet = gained.pet;
    note = gained.note;
    persist();
    updateTray();
    sendView();
  } else {
    spawnPoop(); // 꽝: 응가가 나온다(눌러서 치울 수 있다)
  }
  if (result.kind !== 'dud') behavior = react(behavior, 'happy', Date.now());
  say(giftText(result) + note);
}

/** 1분마다: 때가 되었고 오늘 한도(3번)가 남았으면 선물을 가져온다. */
function maybeOfferGift(now: number): void {
  if (!collectionPath || (giftWin && !giftWin.isDestroyed()) || stageOf(pet) === 'egg' || now < nextGiftAt || awaySitting()) return;
  const r = offerGift(collection, localDay(now));
  collection = r.collection;
  if (!r.ok) {
    nextGiftAt = now + 60 * 60_000; // 오늘은 다 가져왔다: 날짜가 바뀐 뒤 다시 본다
    return;
  }
  saveCollectionSafe();
  nextGiftAt = now + nextGiftDelayMs(Math.random);
  openGiftBox();
}

/** 켜 둔 시간으로 받는 뽑기권: 1분마다 흐른 시간을 더한다(컴퓨터가 잠든 사이 같은 긴 공백은 1분만 센다). */
let lastUptimeAt = 0;
function accrueUptime(): void {
  if (!collectionPath) return;
  const now = Date.now();
  const gap = lastUptimeAt === 0 ? 0 : Math.min(now - lastUptimeAt, 2 * 60_000);
  lastUptimeAt = now;
  const r = addUptime(collection, gap, localDay(now));
  collection = r.collection;
  if (r.tickets > 0) {
    saveCollectionSafe();
    if (!serverAward('uptime', r.tickets, 1, localDay(now), (g) => L(`함께 있어 줘서 고마워요! 뽑기권 +${g}장`, `Thanks for staying with me! +${g} ticket(s)`))) {
      announceTickets(L(`함께 있어 줘서 고마워요! 뽑기권 +${r.tickets}장`, `Thanks for staying with me! +${r.tickets} ticket(s)`));
    }
  }
}

/** 오늘 처음 켰으면 출석 보상을 준다. */
function checkDaily(): void {
  if (!collectionPath) return;
  if (serverOn() && serverGame) {
    // 서버 기준: 하루 한 번 서버가 정한 만큼 받는다(로컬 출석 기록은 건드리지 않는다).
    void serverGame.claimDaily().then((r) => {
      if (!r) return;
      collection = { ...collection, tickets: r.tickets };
      saveCollectionSafe();
      if (r.granted > 0) announceTickets(L(`오늘의 출석 보상! 뽑기권 +${r.granted}장`, `Daily check-in reward! +${r.granted} ticket(s)`));
    });
    return;
  }
  const r = claimDaily(collection, localDay(Date.now()));
  if (r.tickets === 0) return;
  collection = r.collection;
  saveCollectionSafe();
  announceTickets(L(`오늘의 출석 보상! 뽑기권 +${r.tickets}장`, `Daily check-in reward! +${r.tickets} ticket(s)`));
}

function stepContext(now: number, dtMs: number): StepContext {
  const cursor = screen.getCursorScreenPoint();
  return {
    now,
    dtMs,
    areas: screen.getAllDisplays().map((d) => d.workArea),
    size: petSize,
    rng: Math.random,
    cursor,
    cursorIdleMs: now - lastCursorMoveAt,
    stage: stageOf(pet),
    // 종마다 다른 걸음 빠르기·활동성·날기(지금 보이는 모습 기준: 전설 단계 날개는 보일 때부터 난다)
    traits: traitsOf(pet.speciesId, effectiveStage(stageOf(pet), settings.displayStage)),
    // 종마다 고유한 행동(펭귄 미끄러지기·앵무새 노래 …)
    signatures: signaturesOf(pet.speciesId, stageOf(pet)),
    // 물에서 살거나 물과 뭍을 오가는 종에게만 연못이 있다
    pool: currentPool,
  };
}

function setScanStatus(text: string): void {
  if (text === scanStatus) return;
  scanStatus = text;
  updateTray();
}

function persistProgress(): void {
  try {
    saveProgress(progressPath, progress);
  } catch (error) {
    console.error('진행도 저장 실패', error);
  }
}

/** 열려 있는 로컬 페이지를 검사해서 새 문제를 대기열에 넣고, 고친 것을 찾아 보상한다. */
async function scanOnce(): Promise<void> {
  if (scanning) return;
  if (!settings.inspectEnabled) {
    queue = [];
    setScanStatus(L('검사: 꺼져 있어요 (설정에서 켤 수 있어요)', 'Inspection: off (turn it on in Settings)'));
    return;
  }
  if (stageOf(pet) === 'egg') {
    queue = [];
    setScanStatus(L('검사: 알이 부화하면 시작해요', 'Inspection: starts when the egg hatches'));
    return;
  }
  scanning = true;
  try {
    const now = Date.now();
    const fromExtension = extensionFeed.scan(now);
    const result = mergeScans(await scanLocalPages(CDP_PORT), fromExtension);
    lastFindings = result.findings;
    lastConnected = result.reachable;
    refreshResults();
    if (!result.reachable) {
      queue = [];
      if (notice) setNotice(null, false);
      setScanStatus(L(STATUS_OFF_KO, STATUS_OFF_EN));
      return;
    }
    setScanStatus(L(`검사: ${fromExtension.reachable ? '확장 연결됨' : '연결됨'} · 로컬 페이지 ${result.scannedUrls.length}개`, `Inspection: ${fromExtension.reachable ? 'extension connected' : 'connected'} · ${result.scannedUrls.length} local page(s)`));

    const fixed = detectFixes(progress, result.scannedUrls, new Set(result.findings.map((f) => f.key)));
    if (fixed.length > 0) {
      progress = markFixed(progress, fixed);
      let message = '';
      earnLearningCoins(fixed.map(() => 'fixed' as const));
      for (let i = 0; i < fixed.length; i++) {
        const r = learn(applyElapsedInPlace(), 'fixed');
        pet = r.pet;
        message = r.message;
      }
      say(fixed.length === 1 ? message : L(`${fixed.length}개나 고쳤네요! 경험치 +${fixed.length * LEARN_XP.fixed}`, `You fixed ${fixed.length} issues! XP +${fixed.length * LEARN_XP.fixed}`));
      for (const key of fixed) {
        const ruleId = ruleIdOfKey(key);
        if (ruleId) recordGrowth({ kind: 'fix', ruleId });
      }
      updateTray();
      sendView();
      persist();
    }

    // 고쳐서 사라진 문제는 더 알리지 않는다.
    if (notice && (!result.findings.some((f) => f.key === notice?.key) || isMuted(notice, settings))) setNotice(null, false);
    progress = prune(progress, now);
    // 화면에 위치가 있는 문제를 먼저 알린다.
    queue = pendingFindings(visibleFindings(result.findings, settings), progress, now).sort((a, b) => Number(b.rect !== null) - Number(a.rect !== null));
    persistProgress();
  } finally {
    scanning = false;
  }
}

/** 검사 주기를 설정에 맞춰 다시 건다 */
function scheduleScan(): void {
  if (scanTimer) clearInterval(scanTimer);
  scanTimer = setInterval(() => void scanOnce(), settings.scanSeconds * 1000);
}

/** 설정을 바꿔 저장하고 바로 적용한다. 어떤 값이 와도 sanitizeSettings 로 걸러서 항상 유효한 설정만 쓴다. */
function applySettings(patch: unknown): Settings {
  const before = settings;
  const incoming = typeof patch === 'object' && patch !== null ? (patch as Record<string, unknown>) : {};
  settings = sanitizeSettings({ ...settings, ...incoming });
  try {
    saveSettings(settingsPath, settings);
  } catch (error) {
    console.error('설정 저장 실패', error);
  }
  if (settings.language !== before.language && win && !win.isDestroyed()) win.webContents.send('pet:lang', currentLang());
  if (settings.variant !== before.variant || settings.accessory !== before.accessory || settings.neck !== before.neck || settings.effect !== before.effect || settings.prop !== before.prop || settings.petName !== before.petName || settings.displayStage !== before.displayStage || settings.cardSpecies !== before.cardSpecies) scheduleCardPush();
  if (settings.variant !== before.variant || settings.accessory !== before.accessory || settings.neck !== before.neck || settings.effect !== before.effect || settings.prop !== before.prop) {
    const had = collection;
    saveActiveLook();
    if (collection !== had) saveCollectionSafe();
  }
  if (settings.showCompanion !== before.showCompanion) void refreshCompanion();
  if (settings.scanSeconds !== before.scanSeconds) scheduleScan();
  queue = visibleFindings(queue, settings);
  if (notice && isMuted(notice, settings)) setNotice(null, false);
  refreshResults();
  if (!settings.inspectEnabled) {
    queue = [];
    setNotice(null, false);
  } else if (!before.inspectEnabled) {
    void scanOnce();
  }
  updateTray();
  sendView();
  return settings;
}

/** 문제 키(주소|규칙|요소 경로)에서 규칙 id 를 꺼낸다. 모르는 규칙이면 null. */
function ruleIdOfKey(key: string): RuleId | null {
  const id = key.split('|')[1];
  return (RULE_IDS as readonly string[]).includes(id ?? '') ? (id as RuleId) : null;
}

/** 업적 계산에 쓰는 바깥 정보: 읽은 지식 수와 컬렉션 현황 */
function growthCtx(): { tipsSeen: number; collected: number; pulls: number; hiddenOwned: number; friends: number; friendLevel: number; cosmetics: number; legendCosmetics: number; props: number; companionHours: number; cosmeticProgress: CosmeticProgress } {
  const owned = collection ? seenIds(collection) : [];
  const cos = collection ? cosmeticCollection(growth, wardrobeExtra()) : [];
  const cosProgress: CosmeticProgress = {
    owned: cos.filter((c) => c.owned).length,
    total: cos.length,
    byGrade: RARITIES.map((rarity) => ({ rarity, owned: cos.filter((c) => c.rarity === rarity && c.owned).length, total: cos.filter((c) => c.rarity === rarity).length })).filter((r) => r.total > 0),
  };
  const mates = friendsCache.filter((f) => f.status === 'friend');
  return {
    cosmetics: cosProgress.owned,
    legendCosmetics: cos.filter((c) => c.owned && (c.rarity === 'legend' || c.rarity === 'hidden')).length,
    props: cos.filter((c) => c.kind === 'prop' && c.owned).length,
    companionHours: mates.reduce((m, f) => Math.max(m, f.companion_hours ?? 0), 0),
    cosmeticProgress: cosProgress,
    friends: mates.length,
    friendLevel: mates.reduce((m, f) => Math.max(m, f.level), 0),
    tipsSeen: progress.tipsSeen.length,
    collected: owned.length,
    pulls: collection?.pulls ?? 0,
    hiddenOwned: owned.filter((id) => isHiddenSpecies(id)).length,
  };
}

/** 한 일을 성장 기록에 남기고, 새로 달성한 업적이 있으면 경험치를 주고 펫이 알린다. */
function recordGrowth(event: GrowthEvent): void {
  const result = applyEvent(growth, event, Date.now(), growthCtx());
  growth = result.growth;
  scheduleCardPush();
  if (event.kind === 'care' && collectionPath) {
    const care = claimCare(collection, growth.counters.care);
    if (care.tickets > 0) {
      collection = care.collection;
      saveCollectionSafe();
      if (serverOn()) void serverGame?.grantCoins('care', `care:${collection.careTicketsGiven}`).then((r) => { if (r && r.granted > 0) say(L(`게임머니 +${r.granted}`, `Game money +${r.granted}`)); });
      if (!serverAward('care', care.tickets, 1, `care:${collection.careTicketsGiven - care.tickets}`, (g) => L(`열심히 돌봐 줘서 뽑기권 +${g}장!`, `Thanks for taking care of me! +${g} ticket(s)!`))) {
        announceTickets(L(`열심히 돌봐 줘서 뽑기권 +${care.tickets}장!`, `Thanks for taking care of me! +${care.tickets} ticket(s)!`));
      }
    }
  }
  try {
    saveGrowth(growthPath, growth);
  } catch (error) {
    console.error('성장 기록 저장 실패', error);
  }
  if (codexWin && !codexWin.isDestroyed()) codexWin.webContents.send('codex:refresh');
  if (result.unlocked.length === 0) return;

  let xp = 0;
  let note = '';
  for (const a of result.unlocked) {
    const gained = gainXp(applyElapsedInPlace(), a.xp);
    pet = gained.pet;
    xp += a.xp;
    note += gained.note;
  }
  if (serverOn()) for (const a of result.unlocked) void serverGame?.grantCoins('achievement', a.id);
  persist();
  updateTray();
  sendView();
  // 방금 한 일의 말풍선이 지나간 뒤에 알린다.
  const names = result.unlocked.map((a) => (currentLang() === 'en' ? nameEn(a.name) : a.name)).join(', ');
  const rewards = rewardsFor(result.unlocked.map((a) => a.id));
  let text = L('업적 달성: ', 'Achievement unlocked: ') + names + L('! 경험치 +', '! XP +') + xp + note;
  const reward = rewardText(rewards);
  if (reward) text += '\n' + reward;
  const firstAccessory = rewards.accessories[0];
  if (firstAccessory && settings.accessory === 'none') {
    applySettings({ accessory: firstAccessory });
    text += '\n' + L(ACCESSORY_NAMES[firstAccessory] + ' 을(를) 바로 달아 줬어요!', `I put on the ${nameEn(ACCESSORY_NAMES[firstAccessory])} right away!`);
  }
  refreshWardrobe();
  setTimeout(() => say(text), 2_500);
}

function refreshResults(): void {
  if (resultsWin && !resultsWin.isDestroyed()) resultsWin.webContents.send('results:refresh');
}

function closeResults(): void {
  if (resultsWin && !resultsWin.isDestroyed()) resultsWin.close();
  resultsWin = null;
}

function openResults(): void {
  if (resultsWin && !resultsWin.isDestroyed()) {
    resultsWin.show();
    resultsWin.focus();
    return;
  }
  const area = screen.getDisplayNearestPoint({ x: Math.round(behavior.x), y: Math.round(behavior.y) }).workArea;
  const width = 520;
  const height = Math.min(680, area.height - 40);
  const w = new BrowserWindow({
    x: area.x + Math.round((area.width - width) / 2),
    y: area.y + Math.round((area.height - height) / 2),
    width,
    height,
    resizable: true,
    minimizable: false,
    maximizable: false,
    autoHideMenuBar: true,
    title: L('검사 결과', 'Inspection results'),
    backgroundColor: '#fffdf5',
    show: false,
    webPreferences: {
      preload: path.join(projectRoot, 'static', 'results-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  w.setMenu(null);
  w.setAlwaysOnTop(true, 'screen-saver');
  w.once('ready-to-show', () => w.show());
  w.on('closed', () => {
    if (resultsWin === w) resultsWin = null;
  });
  void w.loadFile(path.join(projectRoot, 'static', 'results.html'));
  resultsWin = w;
}

/** IPC 로 받은 문제 키가 쓸 만한 문자열인지 */
const isKey = (v: unknown): v is string => typeof v === 'string' && v !== '' && v.length <= 600;

/** 뽑기로 얻은 꾸미기와 가진 동물(업적으로 연 것과 합쳐서 쓴다) */
function wardrobeExtra(): Extra {
  return { accessories: collection.accessories, variants: collection.variants, necks: collection.necks, effects: collection.effects, props: collection.props, species: ownedIds(collection), stage: stageOf(pet) };
}

/** 꾸미기 창에 보여 줄 값. 알이면 새끼 모습으로 미리 보여 준다. */
function wardrobeData() {
  const stage = effectiveStage(stageOf(pet), settings.displayStage);
  return {
    ...buildWardrobe(growth, { speciesId: pet.speciesId, variant: settings.variant, accessory: settings.accessory, neck: settings.neck, effect: settings.effect, prop: settings.prop, name: settings.petName, cardSpecies: settings.cardSpecies, displayStage: settings.displayStage }, wardrobeExtra()),
    stage: (stage === 'egg' ? 'baby' : stage) as 'baby' | 'adult' | 'legend',
  };
}

/** 꾸미기를 바꾼다. 요청이 어떤 값이든 아는 값만 받고, 업적으로 아직 안 열린 것은 버린다. */
function applyWardrobe(raw: unknown) {
  const r = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const wanted: WardrobePatch = {};
  if (isVariant(r['variant'])) wanted.variant = r['variant'];
  if (isAccessory(r['accessory'])) wanted.accessory = r['accessory'];
  if (isNeck(r['neck'])) wanted.neck = r['neck'];
  if (isEffect(r['effect'])) wanted.effect = r['effect'];
  if (isProp(r['prop'])) wanted.prop = r['prop'];
  if (typeof r['name'] === 'string') wanted.name = r['name'];
  if (isDisplayStage(r['displayStage'])) wanted.displayStage = r['displayStage'];
  if (r['cardSpecies'] === 'current' || isSpeciesId(r['cardSpecies'])) wanted.cardSpecies = r['cardSpecies'];
  const ok = allowedPatch(growth, wanted, wardrobeExtra());
  const settingsPatch = {
    ...(ok.variant !== undefined ? { variant: ok.variant } : {}),
    ...(ok.accessory !== undefined ? { accessory: ok.accessory } : {}),
    ...(ok.neck !== undefined ? { neck: ok.neck } : {}),
    ...(ok.effect !== undefined ? { effect: ok.effect } : {}),
    ...(ok.prop !== undefined ? { prop: ok.prop } : {}),
    ...(ok.name !== undefined ? { petName: ok.name } : {}),
    ...(ok.displayStage !== undefined ? { displayStage: ok.displayStage } : {}),
    ...(ok.cardSpecies !== undefined ? { cardSpecies: ok.cardSpecies } : {}),
  };
  const previousName = settings.petName;
  if (Object.keys(settingsPatch).length > 0) applySettings(settingsPatch);
  // 이름을 바꿨으면 펫이 말풍선으로 알려 준다(창이 닫혀도 적용됐다는 걸 알 수 있게).
  if (ok.name !== undefined && ok.name !== previousName) {
    say(ok.name === '' ? L('이름을 지웠어요', 'Name cleared') : L(`이제 내 이름은 '${ok.name}'(이)에요!`, `My name is '${ok.name}' now!`));
  }
  return wardrobeData();
}

/** 프로필 카드 배경: 서버가 가진 배경과 고른 배경을 읽어 꾸미기 창에 보낸다. 로그인하지 않았으면 기본 배경만 보인다. */
async function backgroundsView(message = '', ok = true): Promise<BackgroundsView> {
  const base: BackgroundsView = { ok, message, loggedIn: false, coins: 0, price: BACKGROUND_PRICE, owned: [], selected: DEFAULT_BACKGROUND };
  const rpc = auth?.serverRpc;
  if (!rpc || !serverOn()) return { ...base, message: message || L('로그인하면 프로필 카드 배경을 살 수 있어요', 'Log in to buy profile card backgrounds') };
  const [mine] = await Promise.all([rpc.call<{ owned?: unknown; selected?: unknown; price?: unknown }>('my_card_backgrounds'), serverGame?.refresh()]);
  if (mine.error || !mine.data) return { ...base, ok: false, message: friendlyError(mine.error?.message ?? '') };
  const owned = Array.isArray(mine.data.owned) ? mine.data.owned.filter(isCardBackground) : [];
  return {
    ...base,
    loggedIn: true,
    coins: serverGame?.state?.coins ?? 0,
    price: typeof mine.data.price === 'number' ? mine.data.price : BACKGROUND_PRICE,
    owned,
    selected: isCardBackground(mine.data.selected) ? mine.data.selected : DEFAULT_BACKGROUND,
  };
}

async function backgroundAct(fn: 'buy_card_background' | 'set_card_background', bg: unknown): Promise<BackgroundsView> {
  const rpc = auth?.serverRpc;
  if (!isCardBackground(bg) || (fn === 'buy_card_background' && bg === DEFAULT_BACKGROUND)) return backgroundsView(L('없는 배경이에요', 'Unknown background'), false);
  if (!rpc || !serverOn()) return backgroundsView();
  const r = await rpc.call(fn, { p_bg: bg });
  if (r.error) return backgroundsView(friendlyError(r.error.message), false);
  let done = L('배경을 바꿨어요', 'Background changed');
  if (fn === 'buy_card_background') {
    // 산 배경은 바로 적용한다
    await rpc.call('set_card_background', { p_bg: bg });
    done = L('샀어요! 프로필 카드 배경으로 바꿨어요', 'Bought! It is your profile card background now');
  }
  scheduleCardPush();
  return backgroundsView(done);
}

function refreshWardrobe(): void {
  if (wardrobeWin && !wardrobeWin.isDestroyed()) wardrobeWin.webContents.send('wardrobe:refresh');
}

function closeWardrobe(): void {
  if (wardrobeWin && !wardrobeWin.isDestroyed()) wardrobeWin.close();
  wardrobeWin = null;
}

function openWardrobe(): void {
  if (wardrobeWin && !wardrobeWin.isDestroyed()) {
    wardrobeWin.show();
    wardrobeWin.focus();
    return;
  }
  const area = screen.getDisplayNearestPoint({ x: Math.round(behavior.x), y: Math.round(behavior.y) }).workArea;
  const width = 460;
  const height = Math.min(700, area.height - 40);
  const w = new BrowserWindow({
    x: area.x + Math.round((area.width - width) / 2),
    y: area.y + Math.round((area.height - height) / 2),
    width,
    height,
    resizable: false,
    minimizable: false,
    maximizable: false,
    autoHideMenuBar: true,
    title: L('꾸미기', 'Customize'),
    backgroundColor: '#fffdf5',
    show: false,
    webPreferences: {
      preload: path.join(projectRoot, 'static', 'wardrobe-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  w.setMenu(null);
  w.setAlwaysOnTop(true, 'screen-saver');
  w.once('ready-to-show', () => w.show());
  w.on('closed', () => {
    if (wardrobeWin === w) wardrobeWin = null;
  });
  void w.loadFile(path.join(projectRoot, 'static', 'wardrobe.html'));
  wardrobeWin = w;
}

/** 지금 펫의 프로필 카드(SVG)를 파일로 저장한다. GitHub 프로필 README 에 걸 수 있다. */
async function exportCard(): Promise<void> {
  const current = applyElapsedInPlace();
  collection = syncActive(collection, current, settings.petName);
  // 카드에는 고른 동물(없으면 지금 키우는 동물) 자신의 레벨·모습이 나온다.
  // 서버 카드와 같은 규칙으로 한 마리를 골라, 그 개체의 이름·모습만 쓴다(지금 키우는 개체가 아니면 기본 모습).
  const pick = pickCardPet(collection, settings.cardSpecies);
  const svg = renderProfileCard({
    pet: pick.isActive || !pick.owned ? current : pick.owned.pet,
    stage: pick.isActive ? effectiveStage(stageOf(current), settings.displayStage) : undefined,
    name: pick.isActive ? settings.petName : (pick.owned?.name ?? ''),
    style: ((l) => ({ variant: l.variant, accessory: l.accessory, neck: l.neck, effect: l.effect }))(pick.isActive ? lookFromSettings(settings) : (pick.owned?.look ?? NO_LOOK)),
    prop: pick.isActive ? settings.prop : (pick.owned?.look?.prop ?? 'none'),
    codex: buildCodex(growth, growthCtx(), Date.now()),
  });
  const result = await dialog.showSaveDialog({
    title: L('프로필 카드 저장', 'Save profile card'),
    defaultPath: path.join(app.getPath('documents'), 'pet-card.svg'),
    filters: [{ name: L('SVG 이미지', 'SVG image'), extensions: ['svg'] }],
  });
  if (result.canceled || !result.filePath) return;
  try {
    fs.writeFileSync(result.filePath, svg + '\n', 'utf8');
    say(L('움직이는 프로필 카드를 저장했어요! 프로필 저장소의 assets 폴더에 올리면 돼요', 'Saved the animated profile card! Upload it to the assets folder of your profile repo'));
    shell.showItemInFolder(result.filePath);
  } catch (error) {
    console.error('프로필 카드 저장 실패', error);
    say(L('프로필 카드를 저장하지 못했어요', 'Could not save the profile card'));
  }
}

function closeCodex(): void {
  if (codexWin && !codexWin.isDestroyed()) codexWin.close();
  codexWin = null;
}

// ---- 랭킹: 서버가 계산한 점수를 보여 준다(로그인한 사용자만) ----
let rankingWin: BrowserWindow | null = null;
const RANKING_METRICS = ['species', 'hidden', 'pets', 'level', 'pulls', 'cosmetics'] as const;

async function rankingData(metric: unknown) {
  const m = RANKING_METRICS.find((x) => x === metric) ?? 'species';
  const rpc = auth?.serverRpc;
  if (!rpc || !serverOn()) return { ok: false, message: L('로그인하면 랭킹을 볼 수 있어요', 'Log in to see rankings'), metric: m, rows: [] };
  const [board, me] = await Promise.all([
    rpc.call<unknown[]>('leaderboard', { p_metric: m, p_limit: 20 }),
    rpc.call<{ github_login: string; show_in_ranking: boolean; scores: Record<string, number>; ranks: Record<string, number> }>('my_summary'),
  ]);
  if (board.error || !board.data) return { ok: false, message: friendlyError(board.error?.message ?? ''), metric: m, rows: [] };
  return { ok: true, metric: m, rows: board.data, me: me.data ?? undefined };
}

function openRanking(): void {
  if (rankingWin && !rankingWin.isDestroyed()) {
    rankingWin.show();
    rankingWin.focus();
    return;
  }
  const area = screen.getDisplayNearestPoint({ x: Math.round(behavior.x), y: Math.round(behavior.y) }).workArea;
  const width = 440;
  const height = Math.min(640, area.height - 40);
  const w = new BrowserWindow({
    x: area.x + Math.round((area.width - width) / 2),
    y: area.y + Math.round((area.height - height) / 2),
    width,
    height,
    resizable: false,
    minimizable: false,
    maximizable: false,
    autoHideMenuBar: true,
    title: L('랭킹', 'Rankings'),
    backgroundColor: '#fffdf5',
    show: false,
    webPreferences: {
      preload: path.join(projectRoot, 'static', 'ranking-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  w.setMenu(null);
  w.setAlwaysOnTop(true, 'screen-saver');
  w.once('ready-to-show', () => w.show());
  w.on('closed', () => {
    if (rankingWin === w) rankingWin = null;
  });
  void w.loadFile(path.join(projectRoot, 'static', 'ranking.html'));
  rankingWin = w;
}

// ---- 친구: GitHub 아이디로 요청 → 수락. 인사·선물·거래로 친밀도(Lv)가 오르고 레벨마다 둘 다 뽑기권을 받는다 ----
let friendsCache: FriendRow[] = [];
let friendsWin: BrowserWindow | null = null;
let friendsSeen: { incoming: Set<string>; friends: Set<string> } | null = null;

interface FriendsView {
  ok: boolean;
  message?: string;
  tickets: number;
  rows: FriendRow[];
  /** 지금 데리고 다니는 친구의 friendship_id(없으면 null) */
  companionId?: string | null;
  /** 펫 맡아주기(기능이 켜진 때만): 내 맡김 목록과 내 펫을 맡길 수 있는지 */
  sitting?: { list: SittingView[]; canHandOver: boolean };
}

function pendingFriendRequests(): number {
  return friendsCache.filter((f) => f.status === 'incoming').length;
}

/** 서버의 친구 목록을 읽어 캐시한다. notify 면 새 요청·새 친구를 펫이 알린다(처음 읽을 때는 알리지 않는다). */
async function refreshFriends(notify = false): Promise<boolean> {
  const game = serverGame;
  if (!serverOn() || !game) return false;
  const rows = await game.friends();
  if (!rows) return false;
  const prev = friendsSeen;
  friendsCache = rows;
  const incoming = new Set(rows.filter((f) => f.status === 'incoming').map((f) => f.friendship_id));
  const friends = new Set(rows.filter((f) => f.status === 'friend').map((f) => f.friendship_id));
  friendsSeen = { incoming, friends };
  if (notify && prev) {
    const fresh = rows.find((f) => f.status === 'incoming' && !prev.incoming.has(f.friendship_id));
    const accepted = rows.find((f) => f.status === 'friend' && !prev.friends.has(f.friendship_id) && !prev.incoming.has(f.friendship_id));
    if (fresh) say(L(`👋 ${fresh.login} 님이 친구 요청을 보냈어요!`, `👋 ${fresh.login} sent you a friend request!`));
    else if (accepted) say(L(`🎉 ${accepted.login} 님과 친구가 되었어요!`, `🎉 You are now friends with ${accepted.login}!`));
  }
  recordGrowth({ kind: 'sync' });
  return true;
}

// ---- 펫 맡아주기(서버 0037, 설계 docs/pet-sitting-design.md). 스위치 sittingOn() 가 꺼져 있으면 아무것도 하지 않는다 ----
/** 맡아주기를 켰는지: 코드의 스위치, 또는 시험용 환경 변수 TAMA_SITTING=1(두 계정으로 시험할 때 쓴다) */
function sittingOn(): boolean {
  return PET_SITTING_ENABLED || process.env['TAMA_SITTING'] === '1';
}

let sittingsCache: SittingView[] = [];
/** 마지막으로 읽은 맡김 상태(id → 상태). 바뀐 것만 펫이 말한다. null 이면 아직 한 번도 안 읽었다. */
let sittingSeen: Map<string, SittingStatus> | null = null;
/** 내가 직접 답하거나 끝낸 맡김(내가 한 일은 알림으로 다시 알리지 않는다) */
const sittingMine = new Set<string>();
let lastSittingPollAt = 0;

/** 내 펫이 지금 친구에게 맡겨져 여행 중이면 그 맡김 */
function awaySitting(): SittingView | undefined {
  return sittingOn() ? sittingsCache.find((s) => s.role === 'owner' && s.status === 'active') : undefined;
}

/** 팻말을 누르거나 돌볼 수 없는 동작을 했을 때 펫이 하는 말 */
function awayMessage(s: SittingView): string {
  const who = s.sitter_login ?? L('친구', 'a friend');
  return L(`🏠 ${who} 님 집에 놀러 갔어요 · ${elapsedText(s, Date.now())}. 메뉴의 '데려오기'로 데려올 수 있어요`, `🏠 Visiting ${who} · ${elapsedText(s, Date.now())}. Use 'Bring back' in the menu to get it back`);
}

/** 맡기거나 수락할 때 서버에 보내는 내 펫의 지금 상태 */
function ownerPetState(): Record<string, unknown> {
  const p = applyElapsedInPlace();
  return { hunger: p.hunger, happiness: p.happiness, clean: p.clean, xp: Math.floor(p.xp), species_id: p.speciesId };
}

/** 내 펫을 맡길 수 있는지(알이 아니고, 요청 중이거나 맡기는 중인 내 펫이 없을 때) */
function canHandOver(): boolean {
  return stageOf(pet) !== 'egg' && !sittingsCache.some((s) => s.role === 'owner' && isOpen(s));
}

const sittingApplying = new Set<string>();

/** 돌아온 결과를 내 펫에 합친다(보관 파일도 지운다). 종이 달라 못 합치면 경험치만 그 동물에 더한다. */
function finishReturn(ret: SittingReturn): void {
  const r = mergeReturn(applyElapsedInPlace(), ret, Date.now());
  if (r.applied) {
    pet = r.pet;
    persist();
    updateTray();
    sendView();
  } else if (isSpeciesId(ret.species_id)) {
    const owned = bestOf(collection, ret.species_id);
    if (owned) {
      collection = { ...collection, pets: { ...collection.pets, [owned.id]: { ...owned, pet: gainXp(owned.pet, ret.xp_gained).pet } } };
      saveCollectionSafe();
    }
  }
  clearPending(app.getPath('userData'));
  say(returnText(ret, r.note, L));
}

/**
 * 끝난 맡김의 결과를 받는다. 순서: 서버에 받았다고 알림(처음 한 번만 first) → 이 PC 파일 백업 → 보관 파일에 기록 → 합치고 저장.
 * 앱이 중간에 꺼져도 보관 파일이 남아 있어서 다음에 켤 때 이어서 합친다.
 */
async function applySittingReturn(s: SittingView): Promise<void> {
  const game = serverGame;
  const ret = returnFromView(s);
  if (!game || !ret || sittingApplying.has(s.id)) return;
  sittingApplying.add(s.id);
  try {
    const ack = await game.sittingAck(s.id);
    if (!ack) return; // 서버에 닿지 않았다: 다음에 다시 한다
    if (!ack.first) {
      say(L('🏠 펫이 돌아왔어요(다른 PC 에서 이미 받았어요)', '🏠 Your pet is back (another PC already received it)'));
      return;
    }
    try {
      backupLocal(app.getPath('userData'), 'sitting-return');
    } catch (error) {
      console.error('돌아오기 전 백업 실패', error);
    }
    savePending(app.getPath('userData'), ret);
    finishReturn(ret);
  } finally {
    sittingApplying.delete(s.id);
  }
}

/** 메뉴의 "데려오기": 한 번 더 묻고, 서버에 끝내 달라고 한 뒤 결과를 바로 합친다. */
async function recallPet(): Promise<void> {
  const s = awaySitting();
  const game = serverGame;
  if (!s || !game) return;
  const who = s.sitter_login ?? L('친구', 'your friend');
  const r = await dialog.showMessageBox({
    type: 'question',
    title: 'Dotchi Pet',
    message: L(`${who} 님이 돌보던 펫을 데려올까요?`, `Bring your pet back from ${who}?`),
    buttons: [L('데려오기', 'Bring back'), L('취소', 'Cancel')],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
  });
  if (r.response !== 0) return;
  sittingMine.add(s.id);
  const res = await game.sittingEnd(s.id);
  if (!res.ok) {
    say(res.message);
    return;
  }
  await refreshSittings(); // 끝난 결과를 바로 합친다
}

/** 서버에서 내 맡김 목록을 읽고, 바뀐 것을 펫이 말하고, 돌보미 보상(뽑기권)을 받아 온다. 읽었으면 true. */
async function refreshSittings(): Promise<boolean> {
  const game = serverGame;
  if (!sittingOn() || !serverOn() || !game) {
    sittingsCache = [];
    return false;
  }
  const list = await game.sittings();
  lastSittingPollAt = Date.now();
  if (!list) return false;
  const events = diffSittings(sittingSeen, list, sittingMine);
  const wasAway = awaySitting() !== undefined;
  sittingsCache = list;
  if (!wasAway && awaySitting()) {
    // 여행을 떠나는 순간: 하던 일을 멈추고 선물 상자는 거둔다
    closeGift();
    behavior = { ...behavior, mode: 'idle', until: Date.now() + 1_500 };
  }
  sittingSeen = new Map(list.map((s) => [s.id, s.status]));
  if (events.length > 0) say(events.map((e) => eventText(e, L)).slice(0, 2).join(' '));
  for (const s of list) {
    // 주인 쪽: 요청 중이면 그사이 바뀐 내 펫 상태를 최신으로 보내고, 끝난 맡김은 결과를 합친다
    if (s.role === 'owner' && s.status === 'requested' && s.initiator === 'owner') void game.sittingStatePush(s.id, ownerPetState());
    if (s.role === 'owner' && s.status === 'ended' && s.owner_applied === false) await applySittingReturn(s);
    if (!rewardReady(s, Date.now())) continue;
    if (await game.sittingRewardClaim(s.id)) {
      if (game.state) mirrorServer(game.state);
      saveCollectionSafe();
      updateTray();
      say(L(`🎟️ ${s.owner_login ?? '친구'} 님의 펫을 6시간 넘게 돌봐 줘서 뽑기권 +1장!`, `🎟️ You looked after ${s.owner_login ?? "a friend"}'s pet for 6+ hours: +1 ticket!`));
    }
  }
  return true;
}

/** 30초마다: 요청이나 맡김이 있거나 친구 창이 열려 있으면 바로 읽고, 아니면 5분에 한 번만 읽는다(평소 서버 부담을 줄인다). */
function pollSittings(): void {
  if (!sittingOn()) return;
  const busy = sittingsCache.some(isOpen) || (friendsWin !== null && !friendsWin.isDestroyed());
  // 서버·네트워크 오류가 앱에 번지지 않게 여기서 막는다(다음 30초에 다시 읽는다)
  if (busy || Date.now() - lastSittingPollAt >= 5 * 60_000) void refreshSittings().catch((error) => console.error('맡김 목록 읽기 실패', error));
}

async function friendsData(): Promise<FriendsView> {
  if (!serverOn() || !serverGame) return { ok: false, message: L('로그인하면 친구를 사귈 수 있어요', 'Log in to make friends'), tickets: 0, rows: [] };
  const [ok] = await Promise.all([refreshFriends(), serverGame.refresh(), sittingOn() ? refreshSittings() : Promise.resolve(false)]);
  if (!ok) return { ok: false, message: L('친구 목록을 불러오지 못했어요', 'Could not load your friends'), tickets: 0, rows: [] };
  return {
    ok: true,
    tickets: serverGame.state?.tickets ?? 0,
    rows: friendsCache,
    companionId: companionMate.friendshipId(),
    ...(sittingOn() ? { sitting: { list: sittingsCache, canHandOver: canHandOver() } } : {}),
  };
}

async function friendsAct(run: (g: ServerGame) => Promise<{ ok: boolean; message: string }>): Promise<{ ok: boolean; message: string; view: FriendsView }> {
  const game = serverGame;
  if (!serverOn() || !game) return { ok: false, message: L('로그인하면 친구를 사귈 수 있어요', 'Log in to make friends'), view: await friendsData() };
  const r = await run(game);
  const view = await friendsData();
  if (r.ok && game.state) {
    mirrorServer(game.state);
    dropLostCosmetics();
    saveCollectionSafe();
    refreshWardrobe();
    persist();
    updateTray();
    sendView();
  }
  return { ok: r.ok, message: r.message, view };
}

function friendReward(r: { granted: number; level: number; leveled_up?: boolean; tickets_each?: number; mutual?: boolean }, base: string): string {
  const parts = [base];
  if (r.mutual) parts.push(L('서로 인사해서 보너스!', 'Mutual wave bonus!'));
  if (r.granted > 0) parts.push(L(`친밀도 +${r.granted}`, `Intimacy +${r.granted}`));
  if (r.leveled_up) parts.push(L(`✨ 친밀도 Lv.${r.level}! 뽑기권 +${r.tickets_each ?? 0}`, `✨ Intimacy Lv.${r.level}! Tickets +${r.tickets_each ?? 0}`));
  return parts.join(' ');
}

function openFriends(): void {
  if (friendsWin && !friendsWin.isDestroyed()) {
    friendsWin.show();
    friendsWin.focus();
    return;
  }
  const area = screen.getDisplayNearestPoint({ x: Math.round(behavior.x), y: Math.round(behavior.y) }).workArea;
  const width = 500;
  const height = Math.min(660, area.height - 40);
  const w = new BrowserWindow({
    x: area.x + Math.round((area.width - width) / 2),
    y: area.y + Math.round((area.height - height) / 2),
    width,
    height,
    resizable: false,
    minimizable: false,
    maximizable: false,
    autoHideMenuBar: true,
    title: L('친구', 'Friends'),
    backgroundColor: '#fffdf5',
    show: false,
    webPreferences: {
      preload: path.join(projectRoot, 'static', 'friends-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  w.setMenu(null);
  w.setAlwaysOnTop(true, 'screen-saver');
  w.once('ready-to-show', () => w.show());
  w.on('closed', () => {
    if (friendsWin === w) friendsWin = null;
  });
  void w.loadFile(path.join(projectRoot, 'static', 'friends.html'));
  friendsWin = w;
}

// ---- 경매장: 서버의 판매 목록을 보고 사고판다(로그인한 사용자만). 게임머니는 서버가 관리한다 ----
let marketWin: BrowserWindow | null = null;

async function marketData() {
  const rpc = auth?.serverRpc;
  const empty = { coins: 0, listings: [], pets: [], cosmeticListings: [], myCosmetics: [], me: null };
  if (!rpc || !serverOn() || !serverGame) return { ok: false, message: L('로그인하면 경매장을 쓸 수 있어요', 'Log in to use the auction house'), ...empty };
  const [list, mine, cosList, cosMine, st] = await Promise.all([
    rpc.call<unknown[]>('market_listings', { p_limit: 50 }),
    rpc.call<unknown[]>('my_pets'),
    rpc.call<unknown[]>('cosmetic_listings_active', { p_limit: 60 }),
    rpc.call<unknown[]>('my_cosmetics'),
    serverGame.refresh(),
  ]);
  const bad = list.error ?? mine.error ?? cosList.error ?? cosMine.error;
  if (bad) return { ok: false, message: friendlyError(bad.message), ...empty };
  // 꾸미기 미리보기는 지금 키우는 펫에게 입혀 보여 준다
  const me = { speciesId: pet.speciesId, stage: ((s) => (s === 'egg' ? 'baby' : s))(effectiveStage(stageOf(pet), settings.displayStage)) };
  return { ok: st.ok, coins: serverGame.state?.coins ?? 0, tickets: serverGame.state?.tickets ?? 0, listings: list.data ?? [], pets: mine.data ?? [], cosmeticListings: cosList.data ?? [], myCosmetics: cosMine.data ?? [], me };
}

/** 거래·선물로 넘겨준 꾸미기를 아직 입고 있으면 벗긴다(더는 가진 것이 아니다). */
function dropLostCosmetics(): void {
  const extra = wardrobeExtra();
  const patch: Partial<Settings> = {};
  if (!accessoryUnlocked(growth, settings.accessory, extra)) patch.accessory = 'none';
  if (!variantUnlocked(growth, settings.variant, extra)) patch.variant = 'default';
  if (!neckUnlocked(settings.neck, extra)) patch.neck = 'none';
  if (!effectUnlocked(settings.effect, extra)) patch.effect = 'none';
  if (!propUnlocked(settings.prop, extra)) patch.prop = 'none';
  if (Object.keys(patch).length > 0) applySettings(patch);
}

/** 사고팔고 난 뒤: 서버 상태를 다시 읽어 앱의 컬렉션에 반영한다(판 펫은 사라지고 산 펫이 생긴다). */
async function marketAfter(ok: boolean, message: string) {
  if (ok && serverGame?.state) {
    mirrorServer(serverGame.state);
    dropLostCosmetics();
    saveCollectionSafe();
    persist();
    updateTray();
    sendView();
    refreshWardrobe();
  }
  return { ok, message, view: await marketData() };
}

async function marketAct(fn: string, args: Record<string, unknown>, done: string) {
  const rpc = auth?.serverRpc;
  if (!rpc || !serverOn()) return { ok: false, message: L('로그인하면 경매장을 쓸 수 있어요', 'Log in to use the auction house'), view: await marketData() };
  const r = await rpc.call(fn, args);
  if (r.error) return { ok: false, message: friendlyError(r.error.message), view: await marketData() };
  await serverGame?.refresh();
  return marketAfter(true, done);
}

const isUuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);

function openMarket(): void {
  if (marketWin && !marketWin.isDestroyed()) {
    marketWin.show();
    marketWin.focus();
    return;
  }
  const area = screen.getDisplayNearestPoint({ x: Math.round(behavior.x), y: Math.round(behavior.y) }).workArea;
  const width = 480;
  const height = Math.min(620, area.height - 40);
  const w = new BrowserWindow({
    x: area.x + Math.round((area.width - width) / 2),
    y: area.y + Math.round((area.height - height) / 2),
    width,
    height,
    resizable: false,
    minimizable: false,
    maximizable: false,
    autoHideMenuBar: true,
    title: L('경매장', 'Auction house'),
    backgroundColor: '#fffdf5',
    show: false,
    webPreferences: {
      preload: path.join(projectRoot, 'static', 'market-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  w.setMenu(null);
  w.setAlwaysOnTop(true, 'screen-saver');
  w.once('ready-to-show', () => w.show());
  w.on('closed', () => {
    if (marketWin === w) marketWin = null;
  });
  void w.loadFile(path.join(projectRoot, 'static', 'market.html'));
  marketWin = w;
}

function openCodex(): void {
  if (codexWin && !codexWin.isDestroyed()) {
    codexWin.show();
    codexWin.focus();
    return;
  }
  const area = screen.getDisplayNearestPoint({ x: Math.round(behavior.x), y: Math.round(behavior.y) }).workArea;
  const width = 440;
  const height = Math.min(680, area.height - 40);
  const w = new BrowserWindow({
    x: area.x + Math.round((area.width - width) / 2),
    y: area.y + Math.round((area.height - height) / 2),
    width,
    height,
    resizable: false,
    minimizable: false,
    maximizable: false,
    autoHideMenuBar: true,
    title: L('도감·기록', 'Codex & records'),
    backgroundColor: '#fffdf5',
    show: false,
    webPreferences: {
      preload: path.join(projectRoot, 'static', 'codex-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  w.setMenu(null);
  w.setAlwaysOnTop(true, 'screen-saver');
  w.once('ready-to-show', () => w.show());
  w.on('closed', () => {
    if (codexWin === w) codexWin = null;
  });
  void w.loadFile(path.join(projectRoot, 'static', 'codex.html'));
  codexWin = w;
}

function closeSettings(): void {
  if (settingsWin && !settingsWin.isDestroyed()) settingsWin.close();
  settingsWin = null;
}

function openSettings(): void {
  if (settingsWin && !settingsWin.isDestroyed()) {
    settingsWin.show();
    settingsWin.focus();
    return;
  }
  const area = screen.getDisplayNearestPoint({ x: Math.round(behavior.x), y: Math.round(behavior.y) }).workArea;
  const width = 400;
  const height = Math.min(760, area.height - 40);
  const w = new BrowserWindow({
    x: area.x + Math.round((area.width - width) / 2),
    y: area.y + Math.round((area.height - height) / 2),
    width,
    height,
    resizable: false,
    minimizable: false,
    maximizable: false,
    autoHideMenuBar: true,
    title: L('Dotchi Pet 설정', 'Dotchi Pet Settings'),
    backgroundColor: '#fffdf5',
    show: false,
    webPreferences: {
      preload: path.join(projectRoot, 'static', 'settings-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  w.setMenu(null);
  w.setAlwaysOnTop(true, 'screen-saver');
  w.once('ready-to-show', () => w.show());
  w.on('closed', () => {
    if (settingsWin === w) settingsWin = null;
  });
  void w.loadFile(path.join(projectRoot, 'static', 'settings.html'));
  settingsWin = w;
}

/** 자동 업데이트: 설치본에서만, 시작 30초 뒤와 6시간마다 새 버전을 확인한다. */
function setupUpdates(): void {
  if (!app.isPackaged) return;
  // 맥은 서명이 없어 electron-updater 를 쓸 수 없으므로 같은 모양의 직접 만든 업데이트기를 쓴다.
  macUpdater = process.platform === 'darwin' ? createMacUpdater() : null;
  const updater = macUpdater ?? (electronUpdater.autoUpdater as unknown as AutoUpdaterLike);
  updates = new UpdateController(updater, {
    enabled: () => settings.autoUpdate,
    onStatus: (text) => {
      if (settingsWin && !settingsWin.isDestroyed()) settingsWin.webContents.send('update:status', text);
    },
    onDownloaded: () => {
      remindUpdate();
      updateTray();
    },
    // 실패 원인을 userData/updater.log 에 남긴다("왜 업데이트가 안 되지"를 나중에 볼 수 있게).
    onError: (message, manual) => {
      console.error('업데이트 확인 실패', message);
      try {
        const file = path.join(app.getPath('userData'), 'updater.log');
        const line = `${new Date().toISOString()} v${app.getVersion()} ${manual ? 'manual' : 'auto'} ${message.replace(/\s+/g, ' ').slice(0, 300)}
`;
        const old = fs.existsSync(file) && fs.statSync(file).size < 100_000 ? fs.readFileSync(file, 'utf8') : '';
        fs.writeFileSync(file, old + line);
      } catch {
        /* 로그를 못 남겨도 앱은 계속 동작한다 */
      }
    },
  });
  setTimeout(() => void updates?.check(false), UPDATE_FIRST_CHECK_MS);
  setInterval(() => void updates?.check(false), UPDATE_EVERY_MS);
  // 받아 둔 새 버전이 있으면 계속 다시 알린다(설치 전까지)
  setInterval(remindUpdate, UPDATE_REMIND_MS);
}

/** 공지: 시작 1분 뒤와 1시간마다 저장소의 news.json 을 읽어 새 공지를 알린다. */
const NEWS_FIRST_CHECK_MS = 60_000;
const NEWS_EVERY_MS = 60 * 60_000;
const NEWS_GAP_MS = 9_000;

async function checkNews(): Promise<void> {
  if (!settings.showNews) return;
  const items = await fetchNews();
  if (!items) return; // 오프라인이거나 응답이 이상하면 조용히 넘어간다
  newsItems = items;
  const { seen, firstRun } = loadSeen(newsPath);
  const pick = pickNews(items, seen, firstRun);
  try {
    saveSeen(newsPath, pick.seen);
  } catch (error) {
    console.error('공지 기록 저장 실패', error);
    return; // 저장하지 못하면 같은 공지를 계속 알리게 되므로 이번엔 알리지 않는다
  }
  pick.show.forEach((item, i) => setTimeout(() => say(newsText(item)), i * NEWS_GAP_MS));
  const first = pick.show[0];
  if (first && Notification.isSupported()) new Notification({ title: L('Dotchi Pet 공지', 'Dotchi Pet news'), body: newsLocal(first, currentLang()).title }).show();
  updateTray();
}

function setupNews(): void {
  setTimeout(() => void checkNews(), NEWS_FIRST_CHECK_MS);
  setInterval(() => void checkNews(), NEWS_EVERY_MS);
}

/** 새 버전이 준비돼 있으면 말풍선으로, 가끔은 시스템 알림(눌러서 바로 설치)으로 알린다. */
function remindUpdate(): void {
  const r = updates?.remind();
  if (!r) return;
  say(r.text);
  if (r.toast && Notification.isSupported()) {
    const n = new Notification({ title: L('Dotchi Pet 새 버전', 'Dotchi Pet update'), body: r.text.replace(/^새 버전 /, '') + '\n' + L('이 알림을 누르면 바로 설치해요.', 'Click this notification to install now.'), silent: false });
    n.on('click', () => void updates?.installNow());
    n.show();
  }
}

function closeCard(): void {
  if (cardWin && !cardWin.isDestroyed()) cardWin.destroy();
  cardWin = null;
}

/** 펫 근처에 찾은 문제의 배움 카드 창을 연다. */
function openCard(): void {
  if (!active) return;
  closeCard();
  const area = screen.getDisplayNearestPoint({ x: Math.round(behavior.x), y: Math.round(behavior.y) }).workArea;
  const { width, height } = CARD_SIZE;
  const x = Math.round(Math.min(Math.max(behavior.x + petSize / 2 - width / 2, area.x), area.x + area.width - width));
  let y = behavior.y - height - 8;
  if (y < area.y) y = behavior.y + petSize + 8;
  y = Math.round(Math.min(Math.max(y, area.y), area.y + area.height - height));

  const w = new BrowserWindow({
    x,
    y,
    width,
    height,
    frame: false,
    resizable: false,
    skipTaskbar: true,
    show: false,
    backgroundColor: '#fffdf5',
    webPreferences: {
      preload: path.join(projectRoot, 'static', 'card-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  w.setAlwaysOnTop(true, 'screen-saver');
  w.once('ready-to-show', () => w.show());
  w.on('closed', () => {
    if (cardWin === w) cardWin = null;
  });
  void w.loadFile(path.join(projectRoot, 'static', 'card.html'));
  cardWin = w;
}

/**
 * 배움 카드를 닫는다: 퀴즈를 풀고 확인하면 경험치(맞히면 보너스), 나중에 보기로 하면 한동안 다시 알리지 않는다.
 * choice 는 퀴즈에서 고른 보기 번호다. 채점은 여기서 한다.
 */
function finishCard(kind: 'confirm' | 'later' | 'ignore', choice: number | null = null): void {
  const now = Date.now();
  const finding = active;
  if (finding) {
    if (kind === 'confirm') {
      // 퀴즈를 풀지 않은 확인은 받아 주지 않는다.
      if (choice === null || choice < 0 || choice > 2) return;
      const correct = choice === QUIZZES[finding.ruleId].answer;
      progress = confirm(progress, finding.key, now);
      recordGrowth({ kind: 'confirm', ruleId: finding.ruleId, correct });
      if (notice?.key === finding.key) setNotice(null, false);
      const result = learn(applyElapsedInPlace(), 'confirm', correct ? QUIZ_BONUS : 0);
      pet = result.pet;
      say(result.message);
      earnLearningCoins(correct ? ['confirm', 'quiz_bonus'] : ['confirm']);
      persist();
      updateTray();
    } else if (kind === 'ignore') {
      applySettings({ ignored: addIgnored(settings.ignored, finding.key) });
      say(L('이 문제는 더 알리지 않을게요. 검사 결과에서 되돌릴 수 있어요', 'I will not mention this one again. You can undo it in the inspection results'));
    } else {
      progress = snooze(progress, finding.key, now);
    }
    persistProgress();
    queue = queue.filter((f) => f.key !== finding.key);
    active = null;
    behavior = endAlert(behavior, now);
  }
  closeCard();
  sendView();
}

/** 산책 중인지 지난 틱의 값(끝나는 순간을 알아채기 위해) */
let wasStrolling = false;
/** 산책을 도중에 그만둔 것이면 마친 보상(경험치·미션)을 주지 않는다. */
let strollCancelled = false;
/** 우클릭 메뉴를 연 화면 위치(혼자 놀게 두기의 중심) */
let menuPoint: { x: number; y: number } | null = null;
let nextPoopAt = 0;
const poopWins = new Set<BrowserWindow>();

/** 펫 발치에 응가 창을 띄운다. 잠시 뒤 저절로 닫힌다. */
function spawnPoop(): void {
  const { width, height } = POOP_SIZE;
  const x = Math.round(behavior.x + petSize / 2 - width / 2 + (behavior.dir === 'left' ? petSize * 0.35 : -petSize * 0.35));
  const y = Math.round(behavior.y + petSize - height);
  const w = new BrowserWindow({
    x,
    y,
    width,
    height,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    hasShadow: false,
    skipTaskbar: true,
    focusable: false,
    show: false,
  });
  w.setAlwaysOnTop(true, 'screen-saver');
  // 누르면 사라지는 응가: 클릭을 받아야 하므로 클릭 통과는 켜지 않는다(창이 응가 크기뿐이라 방해되지 않는다).
  w.once('ready-to-show', () => w.showInactive());
  void w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(poopHtml()));
  poopWins.add(w);
  const timer = setTimeout(() => {
    if (!w.isDestroyed()) w.destroy();
  }, POOP_LIFE_MS);
  w.on('closed', () => {
    clearTimeout(timer);
    poopWins.delete(w);
  });
}

/** 산책을 시작한다(메뉴). 알이거나 너무 배고프거나 쉬는 중이면 이유를 말풍선으로 알린다. */
function startStrollNow(): void {
  const away = awaySitting();
  if (away) {
    say(awayMessage(away));
    return;
  }
  const now = Date.now();
  const can = canStroll(applyElapsedInPlace());
  if (!can.ok) {
    say(can.message);
    return;
  }
  if (isOccupied(behavior, now)) return;
  if (isStrolling(behavior, now)) {
    say(L('지금 산책 중이에요!', 'I am on a walk right now!'));
    return;
  }
  if (now < behavior.restUntil) {
    say(L('아직 지쳐서 쉬는 중이에요…', 'Still tired and resting…'));
    return;
  }
  behavior = wake(startStroll(behavior, stepContext(now, TICK_MS)), now);
  if (!isStrolling(behavior, now)) return; // 다른 일을 하느라 시작하지 못했다
  nextPoopAt = now + 12_000 + Math.random() * 10_000;
  say(can.message);
  updateTray();
  sendView();
}

/** 산책을 도중에 끝낸다(메뉴). 보상은 없다. */
function endStrollNow(): void {
  const now = Date.now();
  if (!isStrolling(behavior, now)) {
    say(L('지금은 산책 중이 아니에요', 'Not on a walk right now'));
    return;
  }
  behavior = cancelStroll(behavior, now);
  strollCancelled = true;
  say(L('산책을 그만둘게요. 끝까지 안 가서 보상은 없어요', 'Walk cancelled. No reward since it did not finish'));
  updateTray();
  sendView();
}

function act(type: 'touch' | 'feed' | 'play' | 'wash'): ActionResult {
  // 친구에게 맡겨져 여행 중이면 팻말을 누른 것이다: 돌보지 않고 어디 있는지만 말한다.
  const away = awaySitting();
  if (away) {
    say(awayMessage(away));
    return { pet, ok: false, message: '' };
  }
  // 문제를 찾아 알리는 중에 펫을 누르면 쓰다듬기 대신 배움 카드가 열린다.
  if (type === 'touch' && active && behavior.mode === 'alert') {
    openCard();
    return { pet, ok: true, message: '' };
  }
  const now = Date.now();
  // 하나의 행동이 끝나기 전(기절·씻기·먹기·놀기 중)에는 새 돌봄을 받지 않는다.
  if (isOccupied(behavior, now)) return { pet, ok: false, message: '' };
  const current = applyElapsed(pet, now);
  const result = type === 'touch' ? touch(current, now) : type === 'feed' ? feed(current) : type === 'play' ? play(current) : wash(current);
  pet = result.pet;
  if (result.ok) {
    behavior = wake(behavior, now);
    // 손길에 반응하는 동작: 쓰다듬으면 좋아하고, 밥을 주면 먹고, 놀아 주면 폴짝폴짝 논다.
    if (type === 'touch') behavior = react(behavior, 'happy', now);
    else if (type === 'feed') behavior = react(behavior, 'eat', now);
    else if (type === 'wash') behavior = startWash(behavior, now);
    else behavior = trigger(behavior, 'play', stepContext(now, TICK_MS));
  }
  say(result.message);
  updateTray();
  sendView();
  if (result.ok) {
    persist();
    recordGrowth({ kind: 'care', care: type });
    missionReport(type === 'touch' ? 'pet' : 'care');
  }
  return result;
}

/** 가진 동물 중 하나를 꺼내서 키운다(한 번에 한 마리). 지금 동물은 상태를 저장해 넣어 둔다. */
function switchPet(id: string): { ok: boolean; message: string } {
  if (awaySitting()) return { ok: false, message: L('펫이 여행 중이라 동물을 바꿀 수 없어요', 'Your pet is away, so you cannot switch animals') };
  if (id === collection.active) return { ok: false, message: L('이미 키우고 있어요', 'Already raising this one') };
  const now = Date.now();
  saveActiveLook(); // 지금 동물의 꾸미기를 그 동물에게 기억시킨다
  const r = switchActive(collection, id, applyElapsedInPlace(), settings.petName, now);
  if (!r) return { ok: false, message: L('아직 없는 동물이에요', 'You do not have this animal yet') };
  collection = r.collection;
  pet = r.pet;
  shownPetId = id;
  void syncEquipped();
  behavior = { ...behavior, strollUntil: 0 };
  applySettings({ petName: r.name, displayStage: 'auto', ...(r.collection.pets[id]?.look ?? NO_LOOK) }); // 다른 동물은 지금 단계 그대로, 그 동물이 입던 꾸미기로 보여 준다
  dropLostCosmetics(); // 그 사이 팔거나 선물해서 없어진 꾸미기는 벗긴다
  scheduleCardPush(); // 카드에 그릴 개체가 지금 키우는 개체인지 달라질 수 있다
  persist();
  refreshWardrobe();
  updateTray();
  sendView(true);
  const name = r.name || getSpecies(r.pet.speciesId).name;
  say(L(`${name}(이)가 나왔어요!`, `${nameEn(name)} came out!`));
  return { ok: true, message: L(`${name}(을)를 꺼냈어요`, `Took out ${nameEn(name)}`) };
}

function refreshCollection(): void {
  if (collectionWin && !collectionWin.isDestroyed()) collectionWin.webContents.send('collection:refresh');
  if (petsWin && !petsWin.isDestroyed()) petsWin.webContents.send('collection:refresh');
  if (fusionWin && !fusionWin.isDestroyed()) fusionWin.webContents.send('collection:refresh');
  if (growthWin && !growthWin.isDestroyed()) growthWin.webContents.send('collection:refresh');
}

function closeCollection(): void {
  if (collectionWin && !collectionWin.isDestroyed()) collectionWin.close();
  collectionWin = null;
  if (petsWin && !petsWin.isDestroyed()) petsWin.close();
  petsWin = null;
  if (fusionWin && !fusionWin.isDestroyed()) fusionWin.close();
  fusionWin = null;
  if (growthWin && !growthWin.isDestroyed()) growthWin.close();
  growthWin = null;
}

/** 꾸미기 뽑기로 아직 얻을 수 있는 장식·색 수 */
function cosmeticLeft(): number {
  const a = GACHA_ACCESSORIES.filter((x) => x !== 'none' && !accessoryUnlocked(growth, x, wardrobeExtra())).length;
  const v = VARIANTS.filter((x) => x !== 'default' && !variantUnlocked(growth, x, wardrobeExtra())).length;
  const n = COSMETIC_ITEMS.filter((i) => i.gacha && i.kind === 'neck' && !collection.necks.includes(i.id as never)).length;
  const e = COSMETIC_ITEMS.filter((i) => i.gacha && i.kind === 'effect' && !collection.effects.includes(i.id as never)).length;
  const q = COSMETIC_ITEMS.filter((i) => i.gacha && i.kind === 'prop' && !collection.props.includes(i.id as never)).length;
  return a + v + n + e + q;
}

/** 서버에 마지막으로 맞춘 동물별 경험치(안 바뀐 동물은 다시 보내지 않는다) */
const reportedXp = new Map<string, number>();

/** 앱에서 키운 동물들의 경험치를 서버에 맞춘다. 웹의 내 컬렉션이 최고 레벨·성장 단계를 최신으로 보여 주게 한다. */
async function syncPetProgress(): Promise<void> {
  const game = serverGame;
  if (!serverOn() || !game) return;
  const items: Record<string, number> = {};
  // 서버에 올라간 동물(id 가 uuid)만 맞춘다. 아직 서버 id 를 못 받은 로컬 동물은 서버 상태를 읽을 때 id 를 받는다.
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  for (const [id, o] of Object.entries(collection.pets)) {
    const xp = Math.floor(o.pet.xp);
    if (UUID.test(id) && xp > 0 && (reportedXp.get(id) ?? -1) < xp) items[id] = xp;
  }
  if (Object.keys(items).length === 0) return;
  const done = await game.reportPetProgress(items); // 서버에 아직 이 함수가 없으면 null: 다음에 다시 시도한다
  if (done !== null) for (const [id, xp] of Object.entries(items)) reportedXp.set(id, xp);
}

/** 서버가 열어 준 팩(마지막으로 받은 것). 뽑기 창을 열 때 새로 받는다. */
let packChoices: PackChoice[] = [];

/** 화면이 보낸 팩 id 를 믿지 않고, 지금 열린 팩일 때만 쓴다(아니면 기본 팩). */
const validPack = (p: unknown): string => (typeof p === 'string' && packChoices.some((c) => c.id === p) ? p : BASE_PACK);

function collectionData() {
  const history = historyRows(collection.history, (r) => {
    if (r.kind === 'species') return isSpeciesId(r.id) ? getSpecies(r.id).name : null;
    const [kind = '', item = ''] = r.id.split(':');
    return ['accessory', 'variant', 'neck', 'effect', 'prop'].includes(kind) ? cosmeticName(kind as CosmeticKind, item) : null;
  });
  const view = buildCollectionView(collection, cosmeticLeft());
  // 키우는 동물의 꾸미기는 설정이 가장 최신이다(개체에 저장되는 것은 동물을 바꿀 때)
  const pets = view.pets.map((p) => (p.active ? { ...p, look: lookFromSettings(settings) } : p));
  return { ...view, pets, history, coupons: serverGame?.state?.xpCoupons ?? 0, ...(packChoices.length > 1 ? { packs: packChoices } : {}) };
}

/** 뽑을 때마다 뽑기 기록에 한 줄 남긴다(앱·웹 컬렉션의 "뽑기 기록"). */
function recordPull(kind: 'species' | 'cosmetic', id: string, rarity: string, isNew: boolean): void {
  collection = { ...collection, history: addPull(collection.history, { at: Date.now(), kind, id, rarity, isNew }) };
}

/** 동물 뽑기: 로그인(서버 기준)이면 서버가 뽑고 결과만 앱에 반영한다. 서버에 닿지 않으면 뽑지 않고 안내한다. */
async function doPullSpecies(pack?: unknown) {
  if (auth?.user && serverGame) {
    if (!serverGame.ready) return { ok: false as const, message: L('아직 서버와 연결되지 않았어요. 잠시 뒤에 다시 해 주세요', 'Not connected to the server yet. Please try again shortly'), view: collectionData() };
    const r = await serverGame.pullSpecies(validPack(pack));
    if (!r.ok) return { ok: false as const, message: r.message, view: collectionData() };
    collection = syncActive(collection, applyElapsedInPlace(), settings.petName);
    const applied = applyServerPull(collection, r.result, Date.now());
    if (!applied) return { ok: false as const, message: L('알 수 없는 동물이 나왔어요. 앱을 업데이트해 주세요', 'An unknown animal came out. Please update the app'), view: collectionData() };
    collection = applied.collection;
    recordPull('species', r.result.speciesId, applied.rarity, applied.isNew);
    adoptActivePet();
    persist();
    updateTray();
    sendView();
    recordGrowth({ kind: 'sync' });
    const sp = getSpecies(r.result.speciesId as Parameters<typeof getSpecies>[0]);
    const message = applied.isNew
      ? L(`${sp.name}(이)가 새로 왔어요!${applied.hidden ? ' ✨히든 동물!' : ''}`, `${nameEn(sp.name)} joined you!${applied.hidden ? ' ✨Hidden animal!' : ''}`)
      : L(`${sp.name}(이)가 또 나왔어요! (${applied.count}마리째)`, `${nameEn(sp.name)} again! (#${applied.count})`);
    return { ok: true as const, message, id: r.result.speciesId as Parameters<typeof getSpecies>[0], isNew: applied.isNew, rarity: applied.rarity, hidden: applied.hidden, count: applied.count, view: collectionData() };
  }
  return doPullSpeciesLocal();
}

/** 동물 뽑기(로컬). 이미 가진 동물이 나오면 그 동물이 경험치를 받는다. */
function doPullSpeciesLocal() {
  const now = Date.now();
  collection = syncActive(collection, applyElapsedInPlace(), settings.petName);
  const r = pullSpecies(collection, now, Math.random);
  collection = r.collection;
  if (!r.result.ok) return { ok: false as const, message: r.result.reason, view: collectionData() };
  recordPull('species', r.result.id, r.result.rarity, r.result.isNew);
  adoptActivePet();
  persist();
  updateTray();
  sendView();
  recordGrowth({ kind: 'sync' }); // 모은 동물·뽑기 횟수가 늘었으니 업적을 다시 본다
  const sp = getSpecies(r.result.id);
  const message = r.result.isNew
    ? L(`${sp.name}(이)가 새로 왔어요!${r.result.hidden ? ' ✨히든 동물!' : ''}`, `${nameEn(sp.name)} joined you!${r.result.hidden ? ' ✨Hidden animal!' : ''}`)
    : L(`${sp.name}(이)가 또 나왔어요! (${r.result.count}마리째)`, `${nameEn(sp.name)} again! (#${r.result.count})`);
  return { ok: true as const, message, id: r.result.id, isNew: r.result.isNew, rarity: r.result.rarity, hidden: r.result.hidden, count: r.result.count, view: collectionData() };
}

/** 꾸미기 뽑기: 로그인(서버 기준)이면 서버가 뽑는다. */
async function doPullCosmetic(pack?: unknown) {
  if (auth?.user && serverGame) {
    if (!serverGame.ready) return { ok: false as const, message: L('아직 서버와 연결되지 않았어요. 잠시 뒤에 다시 해 주세요', 'Not connected to the server yet. Please try again shortly'), view: collectionData() };
    const r = await serverGame.pullCosmetic(validPack(pack));
    if (!r.ok) return { ok: false as const, message: r.message, view: collectionData() };
    const { kind, itemId } = r.result;
    collection = {
      ...collection,
      tickets: r.result.tickets,
      accessories: kind === 'accessory' && !collection.accessories.includes(itemId as never) ? [...collection.accessories, itemId as never] : collection.accessories,
      variants: kind === 'variant' && !collection.variants.includes(itemId as never) ? [...collection.variants, itemId as never] : collection.variants,
      necks: kind === 'neck' && !collection.necks.includes(itemId as never) ? [...collection.necks, itemId as never] : collection.necks,
      effects: kind === 'effect' && !collection.effects.includes(itemId as never) ? [...collection.effects, itemId as never] : collection.effects,
      props: kind === 'prop' && !collection.props.includes(itemId as never) ? [...collection.props, itemId as never] : collection.props,
    };
    const rarity = isRarity(r.result.rarity) ? r.result.rarity : cosmeticRarity(kind, itemId);
    recordPull('cosmetic', `${kind}:${itemId}`, rarity, true);
    saveCollectionSafe();
    refreshWardrobe();
    const name = cosmeticName(kind as CosmeticKind, itemId);
    return { ok: true as const, message: L(`${name}(을)를 얻었어요!`, `Got ${nameEn(name)}!`), kind, itemId: itemId as never, rarity, view: collectionData() };
  }
  return doPullCosmeticLocal();
}

/** 꾸미기 뽑기(로컬): 아직 못 가진 장식·색 중 하나를 같은 확률로 뽑는다. */
function doPullCosmeticLocal() {
  const achieved = {
    accessories: new Set(ACCESSORIES.filter((a) => a !== 'none' && accessoryUnlocked(growth, a))),
    variants: new Set(VARIANTS.filter((v) => v !== 'default' && variantUnlocked(growth, v))),
  };
  const r = pullCosmetic(collection, { accessories: GACHA_ACCESSORIES, variants: VARIANTS }, achieved, Math.random);
  collection = r.collection;
  if (!r.result.ok) return { ok: false as const, message: r.result.reason, view: collectionData() };
  recordPull('cosmetic', `${r.result.item.kind}:${r.result.item.id}`, r.result.rarity, true);
  saveCollectionSafe();
  refreshWardrobe();
  const item = r.result.item;
  const name = cosmeticName(item.kind, item.id);
  return { ok: true as const, message: L(`${name}(을)를 얻었어요!`, `Got ${nameEn(name)}!`), kind: item.kind, itemId: item.id, rarity: r.result.rarity, view: collectionData() };
}

/** 뽑기 창(collection.html)과 내 펫 창(pets.html)은 같은 통로(collectionApi)를 쓴다. */
function openCollection(): void {
  openCollectionWindow('gacha');
}

function openPets(): void {
  openCollectionWindow('pets');
}

/** 조합 창(fusion.html): 같은 등급 펫·꾸미기 3개를 합친다 */
function openFusion(): void {
  openCollectionWindow('fusion');
}

/** 성장 창(growth.html): 남는 펫을 먹여서 키울 펫의 경험치를 올린다 */
function openGrowth(): void {
  openCollectionWindow('growth');
}

function openCollectionWindow(kind: 'gacha' | 'pets' | 'fusion' | 'growth'): void {
  const existing = kind === 'gacha' ? collectionWin : kind === 'pets' ? petsWin : kind === 'fusion' ? fusionWin : growthWin;
  if (existing && !existing.isDestroyed()) {
    existing.show();
    existing.focus();
    return;
  }
  const area = screen.getDisplayNearestPoint({ x: Math.round(behavior.x), y: Math.round(behavior.y) }).workArea;
  const width = kind === 'fusion' || kind === 'growth' ? 640 : 560;
  const height = Math.min(kind === 'fusion' || kind === 'growth' ? 820 : 720, area.height - 40);
  const w = new BrowserWindow({
    x: area.x + Math.round((area.width - width) / 2),
    y: area.y + Math.round((area.height - height) / 2),
    width,
    height,
    resizable: true,
    minimizable: false,
    maximizable: false,
    autoHideMenuBar: true,
    title: kind === 'gacha' ? L('뽑기', 'Gacha') : kind === 'pets' ? L('내 펫', 'My pets') : kind === 'fusion' ? L('조합', 'Fusion') : L('성장', 'Growth'),
    backgroundColor: '#fffdf5',
    show: false,
    webPreferences: {
      preload: path.join(projectRoot, 'static', 'collection-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  w.setMenu(null);
  w.setAlwaysOnTop(true, 'screen-saver');
  w.once('ready-to-show', () => w.show());
  w.on('closed', () => {
    if (collectionWin === w) collectionWin = null;
    if (petsWin === w) petsWin = null;
    if (fusionWin === w) fusionWin = null;
    if (growthWin === w) growthWin = null;
  });
  void w.loadFile(path.join(projectRoot, 'static', { gacha: 'collection.html', pets: 'pets.html', fusion: 'fusion.html', growth: 'growth.html' }[kind]));
  if (kind === 'gacha') collectionWin = w;
  else if (kind === 'pets') petsWin = w;
  else if (kind === 'fusion') fusionWin = w;
  else growthWin = w;
}

function applyElapsedInPlace(): PetState {
  pet = applyElapsed(pet, Date.now());
  return pet;
}

/** 크롬 확장이 들어 있는 폴더. 설치본은 resources/extension, 개발 중에는 저장소의 extension 폴더다. */
function extensionDir(): string {
  return app.isPackaged ? path.join(process.resourcesPath, 'extension') : path.join(projectRoot, 'extension');
}

/** 탐색기로 확장 폴더를 연다. 크롬의 "압축해제된 확장 프로그램을 로드합니다"에서 이 폴더를 고르면 된다. */
function openExtensionFolder(): void {
  void shell.openPath(extensionDir()).then((error) => {
    if (error) say(L('확장 폴더를 열지 못했어요', 'Could not open the extension folder'));
    else say(L('크롬 주소창에 chrome://extensions → 개발자 모드 → 이 폴더를 로드하세요', 'In Chrome go to chrome://extensions → Developer mode → Load unpacked → this folder'));
  });
}

/** 원격 디버깅 포트가 열린 별도 프로필의 크롬/엣지를 연다. 브라우저를 못 찾으면 false. */
function openInspectBrowser(url: string): boolean {
  const env = process.env as BrowserEnv;
  const exe = findBrowser(env);
  if (!exe) {
    say(L('크롬이나 엣지를 찾지 못했어요', 'Could not find Chrome or Edge'));
    return false;
  }
  const profile = debugProfileDir(env);
  fs.mkdirSync(profile, { recursive: true });
  spawn(exe, launchArgs({ port: CDP_PORT, profile, url }), { detached: true, stdio: 'ignore' }).unref();
  return true;
}

/** 시험 페이지(문제를 일부러 넣어 둔 페이지)를 열어서 검사를 체험해 본다. */
async function openDemo(): Promise<void> {
  let url = `http://localhost:${DEMO_PORT}/`;
  try {
    demoServer ??= await startDemoServer(path.join(projectRoot, 'test-pages'), DEMO_PORT);
    url = demoServer.url;
  } catch {
    // 포트가 이미 쓰이는 중이다(예: npm run demo 가 떠 있음). 그 서버를 그대로 연다.
  }
  if (openInspectBrowser(url)) say(L('시험 페이지를 열었어요. 곧 문제를 찾아볼게요!', 'Opened the demo page. I will look for problems soon!'));
}

/** 딥링크(desktop-tamagotchi://auth?code=…)로 돌아온 로그인 결과를 처리한다. */
async function handleAuthUrl(url: string): Promise<void> {
  if (!auth) return;
  announceAuth(await auth.handleCallback(url));
}

/** 로그인하고 저장분 동기화가 끝난 뒤: 기존 진행을 서버로 한 번 가져오고, 서버 상태를 앱의 컬렉션에 반영한다. */
/** 진행 중인 이벤트의 메뉴 설명: 어떤 효과를 주는지와 언제까지인지(한국 시간) */
function eventHint(e: GameEvent): string {
  const ko: string[] = [];
  const enText: string[] = [];
  if (e.companion_mult > 1) {
    ko.push(`친구 펫 동행 경험치 ${e.companion_mult}배`);
    enText.push(`Companion XP x${e.companion_mult}`);
  }
  if (e.mission_bonus > 0) {
    ko.push(`일일 미션 완료 시 뽑기권 +${e.mission_bonus}장`);
    enText.push(`+${e.mission_bonus} ticket(s) for completing daily missions`);
  }
  const end = new Date(e.ends_at);
  const until = L(`${end.toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' })}까지`, `until ${end.toLocaleDateString('en-US', { timeZone: 'Asia/Seoul' })}`);
  const effect = L(ko.join(' · '), enText.join(' · '));
  return effect ? `${effect}
${until}` : until;
}

// ---- 조합과 경험치 먹이기(판정은 서버. 로그인한 사용자만) ----

const NEED_LOGIN = (): string => L('로그인하면 쓸 수 있어요', 'Log in to use this');

/** 조합 창에 필요한 값: 조합 현황(확률·연속 실패)과, 재료로 쓸 수 있는 꾸미기 목록 */
async function fusionData() {
  const rpc = auth?.serverRpc;
  if (!rpc || !serverOn() || !serverGame) return { ok: false as const, message: NEED_LOGIN(), state: [], cosmetics: [] };
  const [state, mine] = await Promise.all([
    serverGame.fusionState(),
    rpc.call<Array<{ kind: string; item_id: string; rarity: string; tradable: boolean; listing_id: string | null }>>('my_cosmetics'),
  ]);
  if (state === null || mine.error) return { ok: false as const, message: L('서버에서 읽지 못했어요. 잠시 뒤에 다시 해 주세요', 'Could not read from the server. Try again shortly'), state: [], cosmetics: [] };
  const worn = new Set([`accessory:${settings.accessory}`, `variant:${settings.variant}`, `neck:${settings.neck}`, `effect:${settings.effect}`, `prop:${settings.prop}`]);
  const cosmetics = (mine.data ?? [])
    .filter((c) => c.tradable && !c.listing_id && ['accessory', 'variant', 'neck', 'effect', 'prop'].includes(c.kind))
    .map((c) => ({ kind: c.kind, itemId: c.item_id, rarity: c.rarity, name: cosmeticName(c.kind as CosmeticKind, c.item_id), worn: worn.has(`${c.kind}:${c.item_id}`) }));
  return { ok: true as const, message: '', state, cosmetics };
}

/** 서버가 동물을 지우거나 만든 뒤: 서버 상태를 다시 읽어 컬렉션에 반영한다 */
async function syncAfterPetChange(): Promise<void> {
  if (!serverGame) return;
  await serverGame.refresh();
  if (serverGame.state) mirrorServer(serverGame.state);
  persist();
  updateTray();
  sendView();
  refreshCollection();
}

/** 키우는 펫의 지금 경험치를 서버에 올린다(패시브가 서버가 아는 레벨로 계산되므로 조합·먹이기 직전에 맞춘다) */
async function flushActiveProgress(): Promise<void> {
  if (!serverOn() || !serverGame) return;
  collection = syncActive(collection, applyElapsedInPlace(), settings.petName);
  const cur = collection.pets[collection.active];
  if (!cur || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cur.id)) return;
  const xp = Math.floor(cur.pet.xp);
  if (xp > 0) await serverGame.reportPetProgress({ [cur.id]: xp });
}

async function doFusePets(ids: unknown) {
  const fail = async (message: string) => ({ ok: false as const, message, view: collectionData() });
  if (!serverOn() || !serverGame) return fail(NEED_LOGIN());
  if (!Array.isArray(ids) || ids.length !== 3 || ids.some((id) => typeof id !== 'string' || !collection.pets[id])) return fail(L('조합할 동물 3마리를 골라 주세요', 'Pick 3 animals to fuse'));
  await flushActiveProgress(); // 서버가 키우는 펫의 최신 레벨(패시브)로 확률을 계산하게
  const r = await serverGame.fusePets(ids as string[]);
  if (!r.ok) return fail(r.message);
  await syncAfterPetChange();
  const res = r.result;
  // 성공하면 다음 등급 한 마리, 실패해도 같은 등급의 무작위 한 마리가 나온다(species_id 는 이번에 얻은 동물)
  const made = typeof res.species_id === 'string' && isSpeciesId(res.species_id) ? getSpecies(res.species_id) : null;
  const left = Math.max(1, 4 - res.fails + 1);
  const message = res.success && made
    ? L(`조합 성공! ${made.name}(이)가 나왔어요`, `Fusion succeeded! ${nameEn(made.name)} appeared`)
    : L(`조합 실패… 재료 3마리는 사라졌지만 같은 등급의 ${made?.name ?? '동물'}(이)가 나왔어요 (연속 ${res.fails}번째 실패, ${left}번째 안에는 확정)`, `Fusion failed… the 3 are gone, but a ${nameEn(made?.name ?? 'pet')} of the same grade came out (${res.fails} in a row, guaranteed within ${left} more)`);
  say(message);
  return { ok: true as const, message, result: { ...res, speciesName: made?.name ?? null }, view: collectionData() };
}

async function doFuseCosmetics(items: unknown) {
  const empty = { ok: false as const, view: await fusionData() };
  if (!serverOn() || !serverGame) return { ...empty, message: NEED_LOGIN() };
  const valid = Array.isArray(items) && items.length === 3 && items.every((x) => typeof x === 'object' && x !== null && typeof (x as Record<string, unknown>)['kind'] === 'string' && typeof (x as Record<string, unknown>)['itemId'] === 'string');
  if (!valid) return { ...empty, message: L('조합할 꾸미기 3개를 골라 주세요', 'Pick 3 cosmetics to fuse') };
  await flushActiveProgress();
  const r = await serverGame.fuseCosmetics((items as Array<{ kind: string; itemId: string }>).map((x) => ({ kind: x.kind, item_id: x.itemId })));
  if (!r.ok) return { ...empty, message: r.message };
  await serverGame.refresh();
  if (serverGame.state) mirrorServer(serverGame.state);
  dropLostCosmetics();
  saveCollectionSafe();
  refreshWardrobe();
  refreshCollection();
  const res = r.result;
  const name = res.kind && res.item_id ? cosmeticName(res.kind as CosmeticKind, res.item_id) : null;
  const left = Math.max(1, 4 - res.fails + 1);
  const message = res.success && name
    ? L(`조합 성공! ${name}을(를) 얻었어요`, `Fusion succeeded! You got ${name}`)
    : L(`조합 실패… 재료 3개는 사라졌지만 같은 등급의 ${name ?? '꾸미기'}을(를) 얻었어요 (연속 ${res.fails}번째 실패, ${left}번째 안에는 확정)`, `Fusion failed… the 3 are gone, but you got a ${name ?? 'cosmetic'} of the same grade (${res.fails} in a row, guaranteed within ${left} more)`);
  say(message);
  return { ok: true as const, message, result: { ...res, itemName: name }, view: await fusionData() };
}

/** 서버가 정한 경험치를 이 PC 의 동물에 반영한다(키우는 동물이면 살아 있는 상태에도). 키우지 않는 동물이 레벨이 올랐으면 그 마리의 레벨 보상도 받는다. */
function applyTargetXp(target: string, targetXp: number): void {
  const after = collection.pets[target];
  if (after) {
    if (after.pet.xp < targetXp) collection = { ...collection, pets: { ...collection.pets, [target]: { ...after, pet: { ...after.pet, xp: targetXp } } } };
    if (target === collection.active) {
      pet = { ...pet, xp: Math.max(pet.xp, targetXp) };
      persist();
    } else {
      const reward = levelRewards(collection, target);
      collection = reward.collection;
      if (reward.tickets > 0 && !serverAward('level', reward.tickets, reward.tickets, `${target}:${reward.level}`, (g) => L(`레벨 ${reward.level} 보상! 뽑기권 +${g}장`, `Level ${reward.level} reward! +${g} ticket(s)`))) {
        announceTickets(L(`레벨 ${reward.level} 보상! 뽑기권 +${reward.tickets}장`, `Level ${reward.level} reward! +${reward.tickets} ticket(s)`));
      }
    }
    saveCollectionSafe();
  }
  refreshCollection();
}

/** 경험치 쿠폰을 내 동물 한 마리에게 쓴다(성장 창). 판정은 서버가 하고, 서버가 아는 경험치에 더하니 먼저 올려 둔다. */
async function doUseCoupon(target: unknown, count: unknown) {
  const fail = async (message: string) => ({ ok: false as const, message, view: collectionData() });
  if (!serverOn() || !serverGame) return fail(NEED_LOGIN());
  if (typeof target !== 'string' || !collection.pets[target]) return fail(L('경험치 먹이를 줄 동물을 골라 주세요', 'Pick an animal to give treats to'));
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > COUPON_MAX_USE) return fail(L('경험치 먹이는 한 번에 1~100개까지 줄 수 있어요', 'You can give 1-100 treats at a time'));
  collection = syncActive(collection, applyElapsedInPlace(), settings.petName);
  const xp = Math.floor(collection.pets[target]!.pet.xp);
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(target) && xp > 0) await serverGame.reportPetProgress({ [target]: xp });
  const before = levelOf(collection.pets[target]!.pet.xp);
  const r = await serverGame.useXpCoupon(target, count);
  if (!r.ok) return fail(r.message);
  await syncAfterPetChange();
  applyTargetXp(target, r.result.target_xp);
  const lv = levelOf(collection.pets[target]?.pet.xp ?? r.result.target_xp);
  const name = collection.pets[target]?.name || (collection.pets[target] ? getSpecies(collection.pets[target]!.pet.speciesId).name : '');
  const message = L(`${name}에게 경험치 먹이 ${r.result.used}개를 줬어요! 경험치 +${r.result.gained}${lv > before ? ` (Lv.${before} → Lv.${lv})` : ''}`, `Gave ${r.result.used} XP treat(s) to ${nameEn(name)}! XP +${r.result.gained}${lv > before ? ` (Lv.${before} → Lv.${lv})` : ''}`);
  say(message);
  return { ok: true as const, message, result: { ...r.result, level_before: before, level_after: lv }, view: collectionData() };
}

async function doFeedPet(target: unknown, foods: unknown) {
  const fail = async (message: string) => ({ ok: false as const, message, view: collectionData() });
  if (!serverOn() || !serverGame) return fail(NEED_LOGIN());
  if (typeof target !== 'string' || !collection.pets[target]) return fail(L('먹일 대상을 골라 주세요', 'Pick an animal to feed'));
  if (!Array.isArray(foods) || foods.length < 1 || foods.length > 20 || foods.some((id) => typeof id !== 'string' || !collection.pets[id as string] || id === target)) {
    return fail(L('먹일 동물을 1~20마리 골라 주세요 (대상 자신은 안 돼요)', 'Pick 1-20 animals to feed (not the target itself)'));
  }
  // 서버는 자기가 아는 경험치로 계산하니, 먹이기 전에 지금까지의 경험치를 먼저 올려 둔다(대상과 먹일 동물 모두)
  collection = syncActive(collection, applyElapsedInPlace(), settings.petName);
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const items: Record<string, number> = {};
  for (const id of [target, collection.active, ...(foods as string[])]) {
    const xp = Math.floor(collection.pets[id]!.pet.xp);
    if (UUID.test(id) && xp > 0) items[id] = xp;
  }
  if (Object.keys(items).length > 0) await serverGame.reportPetProgress(items);
  const before = levelOf(collection.pets[target]!.pet.xp);
  const r = await serverGame.feedPet(target, foods as string[]);
  if (!r.ok) return fail(r.message);
  await syncAfterPetChange();
  applyTargetXp(target, r.result.target_xp);
  const lv = levelOf(collection.pets[target]?.pet.xp ?? r.result.target_xp);
  const name = collection.pets[target]?.name || (collection.pets[target] ? getSpecies(collection.pets[target]!.pet.speciesId).name : '');
  const message = L(`${name}에게 ${r.result.eaten}마리를 먹였어요! 경험치 +${r.result.gained}${lv > before ? ` (Lv.${before} → Lv.${lv})` : ''}`, `Fed ${r.result.eaten} animal(s) to ${nameEn(name)}! XP +${r.result.gained}${lv > before ? ` (Lv.${before} → Lv.${lv})` : ''}`);
  say(message);
  return { ok: true as const, message, result: { ...r.result, level_before: before, level_after: lv }, view: collectionData() };
}

async function activateServer(): Promise<void> {
  if (!serverGame || !auth?.user) return;
  lastCardPush = ''; // 계정이 바뀌었을 수 있으니 카드 값을 다시 보낸다
  const r = await serverGame.activate();
  if (!r.ok || !serverGame.state) {
    say(r.message ?? L('서버와 연결하지 못했어요. 뽑기는 연결된 뒤에 할 수 있어요', 'Could not connect to the server. You can pull once connected'));
    return;
  }
  mirrorServer(serverGame.state);
  // 업데이트 선물: 서버가 버전마다 한 번만 인정한다(앱이 시작할 때 로컬로 받은 것은 서버 기준으로 덮어쓰였을 수 있어 여기서 다시 확인한다).
  if (app.isPackaged) {
    const gift = await serverGame.grant({ kind: 'update', amount: updateGiftFor(app.getVersion()), key: app.getVersion() });
    if (gift) collection = { ...collection, tickets: gift.tickets };
  }
  saveCollectionSafe();
  say(L(`서버와 연결됐어요. 뽑기권 ${collection.tickets}장 · 어느 PC에서든 같은 계정이에요`, `Connected to the server. ${collection.tickets} ticket(s) · same account on any PC`));
  setTimeout(() => void syncGithubCommits(false), 8_000);
  setTimeout(() => void checkSales(), 20_000);
  setTimeout(() => void checkCosmeticTrades(), 26_000);
  setTimeout(() => void companionLoop(), 34_000);
  setTimeout(() => void syncPetProgress(), 45_000);
  setTimeout(() => void refreshSittings().catch((error) => console.error('맡김 목록 읽기 실패', error)), 20_000);
  setTimeout(() => void checkFriendHighlights(), 40_000);
  setTimeout(() => void refreshEvents(), 16_000);
  setTimeout(() => void loadMissions(), 14_000);
  setTimeout(() => void refreshFriends(), 6_000);
  setTimeout(() => void pushCardExtras(), 12_000);
}

/**
 * 프로필 카드를 풍성하게: 색·장식·이름·모습·연속일·도감·업적 수를 서버에 올린다(로그인했을 때만).
 * 바뀐 것이 있을 때만 5초 모아서 한 번 보내고, 같은 내용은 다시 보내지 않는다. 하루에 한 번은 날짜가 바뀌므로 다시 보낸다
 * (카드가 "연속일이 최신인지"를 보낸 날짜로 판단한다).
 */
let cardPushTimer: ReturnType<typeof setTimeout> | undefined;
let lastCardPush = '';
function scheduleCardPush(): void {
  if (cardPushTimer || !serverOn()) return;
  cardPushTimer = setTimeout(() => {
    cardPushTimer = undefined;
    void pushCardExtras();
  }, 5_000);
}

async function pushCardExtras(): Promise<void> {
  const game = serverGame;
  if (!serverOn() || !game || !collectionPath) return;
  const codex = buildCodex(growth, growthCtx(), Date.now());
  // 카드에 그릴 개체는 서버가 레벨을 정하는 개체와 같다. 그 개체가 지금 키우는 개체일 때만 설정의 모습·이름을 쓰고,
  // 아니면 그 개체 자신의 이름과 그 개체가 마지막으로 입던 꾸미기를 올린다(다른 동물의 닉네임·장식이 붙지 않게).
  const pick = pickCardPet(collection, settings.cardSpecies);
  const look = pick.isActive
    ? { ...lookFromSettings(settings), name: settings.petName }
    : { ...(pick.owned?.look ?? NO_LOOK), name: pick.owned?.name ?? '' };
  const extras: Record<string, unknown> = {
    ...look,
    streak: codex.streak.current,
    fixes: codex.counters.fixes,
    quiz: codex.counters.quizCorrect,
    rules: codex.rulesLearned,
    tips: codex.tipsSeen,
    badges: codex.achievements.filter((a) => a.unlocked).length,
    day: localDay(Date.now()), // 한국 시간 날짜(서버가 카드 값의 날짜를 한국 날짜로 비교한다)
  };
  if (pick.isActive && settings.displayStage !== 'auto') extras['stage'] = settings.displayStage;
  if (settings.cardSpecies !== 'current') extras['species'] = settings.cardSpecies;
  const key = JSON.stringify(extras);
  if (key === lastCardPush) return;
  if (await game.pushCardExtras(extras)) lastCardPush = key;
}

/** 서버에서 일어난 일(판매·선물·친구 소식)을 펫이 말해 주는 알림(5분마다). 구현은 notifier.ts. */
const notifier = createNotifier({
  game: () => serverGame,
  userId: () => auth?.user?.id,
  serverOn: () => serverOn(),
  say: (t) => say(t),
  L,
  seen: new SeenStore(() => path.join(app.getPath('userData'), 'market-seen.json')),
  onTicketGift: (froms) => offerFriendGift(froms),
  applyServerState: ({ cosmetics }) => {
    if (!serverGame?.state) return;
    mirrorServer(serverGame.state);
    if (cosmetics) dropLostCosmetics();
    saveCollectionSafe();
    persist();
    updateTray();
    sendView();
    if (cosmetics) refreshWardrobe();
  },
});
/** 지금 열려 있는 이벤트(메뉴에 보여 준다) */
let activeEvents: GameEvent[] = [];
const refreshEvents = async (): Promise<void> => {
  activeEvents = await notifier.checkEvents();
  if (activeEvents.some((e) => e.id === 'christmas-2026')) await claimChristmasGift();
};

/** 크리스마스 이벤트 선물(하루 1개): 접속해 있으면 알아서 받아 내 꾸미기에 넣고 알려 준다. */
async function claimChristmasGift(): Promise<void> {
  if (!auth?.user || !serverGame || !serverGame.ready) return;
  const r = await serverGame.claimEventGift();
  if (!r || !r.granted || !r.kind || !r.itemId) return;
  const id = r.itemId as never;
  collection = {
    ...collection,
    necks: r.kind === 'neck' && !collection.necks.includes(id) ? [...collection.necks, id] : collection.necks,
    props: r.kind === 'prop' && !collection.props.includes(id) ? [...collection.props, id] : collection.props,
  };
  saveCollectionSafe();
  refreshWardrobe();
  const name = cosmeticName(r.kind as CosmeticKind, r.itemId);
  say(L(`🎄 크리스마스 선물이 도착했어요: ${name}! 이벤트 기간에는 하루에 하나씩 받아요`, `🎄 A Christmas gift arrived: ${nameEn(name)}! You get one a day during the event`));
}
const checkSales = (): Promise<void> => notifier.checkSales();
const checkCosmeticTrades = (): Promise<void> => notifier.checkCosmeticTrades();
const checkFriendHighlights = (): Promise<void> => notifier.checkFriendHighlights();

/** GitHub 기여를 게임머니로 바꾼다(서버가 읽는다). 로그인 직후와 1시간마다. */
async function syncGithubCommits(announce: boolean, report = false): Promise<void> {
  if (!serverOn() || !serverGame) return;
  const r = await serverGame.syncCommits();
  const coupons = r?.coupons ?? 0;
  if (r && (r.granted > 0 || coupons > 0)) {
    const parts = [r.granted > 0 ? L(`게임머니 +${r.granted}`, `game money +${r.granted}`) : '', coupons > 0 ? L(`경험치 먹이 +${coupons}개`, `XP treat +${coupons}`) : ''].filter(Boolean);
    say(L(`GitHub 기여 덕분에 ${parts.join(', ')}!`, `Thanks to your GitHub contributions: ${parts.join(', ')}!`));
    if (coupons > 0) refreshCollection();
  }
  else if (announce && !r) say(L('GitHub 기여는 아직 읽지 못했어요. 나중에 다시 시도해요', 'Could not read GitHub contributions yet. I will try again later'));
  else if (report && r) say(L('GitHub 기여를 확인했어요. 새로 받을 보상이 없어요(1건당 게임머니 5·하루 100까지, 3건마다 경험치 먹이 1개·하루 10개까지)', 'Checked your GitHub contributions. Nothing new to receive (5 game money each up to 100 a day, and 1 XP treat per 3 contributions up to 10 a day)'));
}

/** 연결이 없어서 대기 중이던 뽑기권 획득을 다시 보낸다. */
async function flushServerGrants(): Promise<void> {
  if (!serverGame || !serverOn() || serverGame.pendingCount === 0) return;
  const r = await serverGame.flushPending();
  if (r.tickets !== null) {
    collection = { ...collection, tickets: r.tickets };
    saveCollectionSafe();
    if (r.granted > 0) announceTickets(L(`연결이 돌아와서 뽑기권 +${r.granted}장을 받았어요`, `Back online: +${r.granted} ticket(s) received`));
  }
}

/** 이 PC와 계정에 서로 다른 진행이 있을 때 어느 쪽을 쓸지 묻는다. 어느 쪽을 골라도 덮어쓰이는 쪽은 백업된다. */
async function askSyncChoice(info: ConflictInfo): Promise<Choice> {
  const line = (label: string, s: ConflictInfo['local']) => L(`${label}: 동물 ${s.pets}마리 · 뽑기권 ${s.tickets}장 · 뽑기 ${s.pulls}회`, `${label}: ${s.pets} animal(s) · ${s.tickets} ticket(s) · ${s.pulls} pull(s)`);
  const when = info.accountUpdatedAt ? new Date(info.accountUpdatedAt).toLocaleString() : '';
  const r = await dialog.showMessageBox({
    type: 'question',
    title: L('Dotchi Pet — 계정과 맞추기', 'Dotchi Pet — Sync with account'),
    message: L('이 PC와 계정에 서로 다른 진행이 있어요. 어느 쪽을 쓸까요?', 'This PC and your account have different progress. Which one should be used?'),
    detail: [line(L('이 PC', 'This PC'), info.local), line(L(`계정(${info.accountDevice ?? '다른 PC'}${when ? ', ' + when : ''})`, `Account (${info.accountDevice ?? 'another PC'}${when ? ', ' + when : ''})`), info.account), '', L('덮어쓰이는 쪽의 진행은 백업돼서 나중에 되돌릴 수 있어요.', 'The progress that gets overwritten is backed up, so you can restore it later.')].join('\n'),
    buttons: [L('계정의 진행을 이 PC에 받기 (다시 시작)', 'Use the account progress on this PC (restarts)'), L('이 PC의 진행을 계정에 올리기', 'Upload this PC progress to the account'), L('나중에', 'Later')],
    defaultId: 0,
    cancelId: 2,
    noLink: true,
  });
  return r.response === 0 ? 'account' : r.response === 1 ? 'local' : 'later';
}

function announceAuth(r: { handled: boolean; ok: boolean; message?: string }): void {
  if (!r.handled) return;
  if (r.ok) say(L(`GitHub 로그인 완료! ${auth?.user?.login ?? ''} 님, 어느 PC에서든 같은 계정이에요`, `GitHub login complete! Hi ${auth?.user?.login ?? ''}, same account on any PC`));
  else say(L('로그인하지 못했어요', 'Could not log in') + (r.message ? ': ' + r.message : ''));
}

/** 계정 메뉴: 서버가 설정되지 않았거나, 로그인·로그아웃. */
// ---- 우클릭 메뉴: 내용(모델)을 한 번 만들어 도트 메뉴 창과 트레이가 함께 쓴다(shared/menu.ts) ----
/** 지금 열린 메뉴의 id → 동작. 메뉴를 만들 때마다 새로 채운다. */
let menuHandlers = new Map<string, () => void>();
let lastMenuTab = 'pet';

function buildMenuModel(): MenuModel {
  const handlers = new Map<string, () => void>();
  const on = (id: string, fn: () => void): string => {
    handlers.set(id, fn);
    return id;
  };
  const egg = stageOf(pet) === 'egg';
  const now = Date.now();
  const strolling = isStrolling(behavior, now);
  const logged = serverOn();
  const needLogin = L('로그인하면 쓸 수 있어요', 'Log in to use');
  const away = awaySitting();
  // 여행 중에는 서버가 계산한 상태를 보여 준다(내 PC 의 값은 의미가 없다)
  const st = buildStatus(away ? awayLook(applyElapsedInPlace(), away) : applyElapsedInPlace(), settings.petName, settings.displayStage);

  const demo = (id: string, label: string, what: Trigger): MenuItem => ({
    id: on(id, () => {
      behavior = trigger(behavior, what, stepContext(Date.now(), TICK_MS));
      sendView();
    }),
    label,
    enabled: !egg,
  });

  // 계정: 로그인 전에는 한 줄, 로그인하면 아래에 계정 작업이 모인다
  const user = auth?.user;
  const account: MenuItem = !auth?.enabled
    ? { id: 'account', label: L('계정 (서버 준비 중)', 'Account (server not ready)'), icon: 'cloud', enabled: false }
    : user
      ? {
          id: 'account',
          label: user.login,
          icon: 'cloud',
          children: [
            { id: on('account:sync', () => void accountSync?.reconcile(user.id)), label: L('지금 계정과 맞추기', 'Sync with account now'), icon: 'refresh' },
            { id: on('account:commits', () => void syncGithubCommits(true, true)), label: L('GitHub 기여 지금 확인', 'Check GitHub contributions now'), icon: 'refresh', enabled: logged },
            {
              id: on('account:card', () => {
                const md = cardMarkdown(user.login);
                if (!md) return say(L('이 이름으로는 카드 주소를 만들 수 없어요', 'Cannot build a card URL for this name'));
                clipboard.writeText(md);
                say(L('카드 주소를 복사했어요! 프로필 저장소(내이름/내이름)의 README.md 에 붙여 넣으면 돼요', 'Copied the card URL! Paste it into README.md of your profile repo (yourname/yourname)'));
              }),
              label: L('GitHub 프로필용 카드 주소 복사', 'Copy card URL for GitHub profile'),
              icon: 'card',
            },
            { id: on('account:logout', () => void auth?.signOut().then(() => say(L('로그아웃했어요. 펫은 이 PC에 그대로 있어요', 'Logged out. Your pet stays on this PC')))), label: L('로그아웃', 'Log out'), icon: 'power' },
          ],
        }
      : {
          id: on('account:login', () => {
            say(L('브라우저에서 GitHub 로그인을 마치면 돌아와요', 'I will be back once you finish GitHub login in the browser'));
            void auth?.signIn().catch((e: unknown) => say(L('로그인을 시작하지 못했어요: ', 'Could not start login: ') + String(e instanceof Error ? e.message : e)));
          }),
          label: L('GitHub로 로그인…', 'Log in with GitHub…'),
          icon: 'cloud',
        };

  const news: MenuItem = {
    id: 'news',
    label: L('공지', 'News'),
    icon: 'bell',
    enabled: newsItems.length > 0,
    children: newsItems.slice(0, 5).flatMap((item, i): MenuItem[] => [
      { id: on(`news:${i}`, () => say(newsText(item, currentLang()))), label: `${item.date} ${newsLocal(item, currentLang()).title}`, icon: 'bell' },
      ...(item.url ? [{ id: on(`news:${i}:link`, () => void shell.openExternal(item.url)), label: L('↗ 자세히 보기', '↗ Learn more'), icon: 'globe' as const }] : []),
    ]),
  };

  const more: MenuItem = {
    id: 'more',
    label: L('더보기', 'More'),
    icon: 'dots',
    children: [
      {
        // 새 버전이 준비돼 있지 않을 때도 직접 확인할 수 있게 항상 둔다
        id: on('update:check', () => {
          say(L('새 버전이 있는지 확인하고 있어요…', 'Checking for a new version…'));
          void updates?.check(true).then((text) => {
            if (text) say(text);
          });
        }),
        label: app.isPackaged ? L(`업데이트 확인 (현재 v${app.getVersion()})`, `Check for updates (current v${app.getVersion()})`) : L('업데이트 확인 (설치본에서만)', 'Check for updates (installed app only)'),
        icon: 'update',
        enabled: app.isPackaged,
      },
      {
        // 설치본에서만 동작한다(개발 실행에서 켜면 electron.exe 가 로그인 항목에 등록되기 때문).
        id: on('autostart', () => app.setLoginItemSettings({ openAtLogin: !app.getLoginItemSettings().openAtLogin })),
        label: app.isPackaged ? L('로그인할 때 자동 실행', 'Launch at login') : L('로그인할 때 자동 실행 (설치본에서만)', 'Launch at login (installed app only)'),
        icon: 'power',
        enabled: app.isPackaged,
        checked: app.isPackaged && app.getLoginItemSettings().openAtLogin,
      },
      {
        id: 'demo',
        label: L('동작 보기 (테스트용)', 'Preview moves (test)'),
        icon: 'play',
        children: [
          demo('demo:sleep', L('잠자기', 'Sleep'), 'sleep'),
          demo('demo:run', L('달리기', 'Run'), 'run'),
          demo('demo:climb', L('벽 타기', 'Climb'), 'climb'),
          demo('demo:play', L('혼자 놀기', 'Play alone'), 'play'),
          { id: 'demo:hang', label: L('마우스에 매달리기: 마우스를 10초 가만히 두세요', 'Hang on the mouse: keep the mouse still for 10 seconds'), enabled: false },
        ],
      },
      { id: 'version', label: L(`버전 ${app.getVersion()}`, `Version ${app.getVersion()}`), icon: 'info', enabled: false },
    ],
  };

  const model: MenuModel = {
    header: {
      // 직접 지은 이름은 번역하지 않는다. 종 이름·단계·막대 이름만 영어 모드에서 영어로 바꾼다.
      name: st.named || currentLang() !== 'en' ? st.name : nameEn(st.name),
      sub: currentLang() === 'en' ? st.sub.split(' · ').map((part) => nameEn(part)).join(' · ') : st.sub,
      level: st.level,
      tierName: currentLang() === 'en' ? nameEn(st.tier.name) : st.tier.name,
      tierColor: st.tier.color,
      bars: st.bars.map((b) => ({ label: currentLang() === 'en' ? nameEn(b.label) : b.label, value: b.value, level: b.level })),
    },
    update: updates?.ready
      ? { id: on('update:install', () => void updates?.installNow()), label: L('새 버전 ', 'Install version ') + updates.ready + L(' 설치하고 다시 시작', ' and restart'), icon: 'update' }
      : null,
    care: [
      { id: on('care:touch', () => act('touch')), label: L('쓰다듬기', 'Pet'), icon: 'touch', enabled: !away },
      { id: on('care:feed', () => act('feed')), label: L('밥 주기', 'Feed'), icon: 'feed', enabled: !egg && !away },
      { id: on('care:play', () => act('play')), label: L('놀아주기', 'Play'), icon: 'play', enabled: !egg && !away },
      { id: on('care:wash', () => act('wash')), label: L('씻기기', 'Wash'), icon: 'wash', enabled: !egg && !away },
      { id: on('care:walk', () => (strolling ? endStrollNow() : startStrollNow())), label: strolling ? L('산책 끝내기', 'End walk') : L('산책하기', 'Walk'), icon: 'walk', enabled: !egg && !away },
    ],
    tabs: [
      {
        id: 'pet',
        label: L('내 펫', 'My pet'),
        icon: 'paw',
        items: [
          ...(away ? [{ id: on('sitting:recall', () => void recallPet()), label: L('데려오기', 'Bring back'), icon: 'home' as const, hint: L(`${away.sitter_login ?? '친구'} 님 집에 놀러 갔어요 · ${elapsedText(away, now)}`, `Visiting ${away.sitter_login ?? 'a friend'} · ${elapsedText(away, now)}`) }] : []),
          { id: on('wardrobe', () => openWardrobe()), label: L('꾸미기…', 'Customize…'), icon: 'star' },
          { id: on('pets', () => openPets()), label: L('내 펫…', 'My pets…'), icon: 'paw' },
          { id: on('fusion', () => openFusion()), label: L('조합…', 'Fusion…'), icon: 'tool' },
          { id: on('growth', () => openGrowth()), label: L('성장…', 'Growth…'), icon: 'update' },
          { id: on('collection', () => openCollection()), label: L('뽑기…', 'Gacha…'), icon: 'ticket', badge: String(collection.tickets) },
          { id: on('codex', () => openCodex()), label: L('도감·기록…', 'Codex & records…'), icon: 'book' },
          behavior.home
            ? {
                id: on('home:free', () => {
                  behavior = clearHome(behavior);
                  say(L('이제 마음대로 돌아다닐게요!', 'I will roam freely now!'));
                }),
                label: L('자유롭게 돌아다니게 하기', 'Let it roam freely'),
                icon: 'home',
              }
            : {
                id: on('home:here', () => {
                  const p = menuPoint ?? { x: behavior.x + petSize / 2, y: behavior.y + petSize / 2 };
                  behavior = setHome(behavior, p.x, p.y);
                  say(L('여기서 혼자 놀고 있을게요!', 'I will play here by myself!'));
                }),
                label: L('혼자 놀게 두기 (여기서만)', 'Let it play alone (here only)'),
                icon: 'home',
                enabled: !egg,
              },
          { id: on('card:export', () => void exportCard()), label: L('프로필 카드 내보내기…', 'Export profile card…'), icon: 'card' },
        ],
      },
      {
        id: 'play',
        label: L('온라인', 'Online'),
        icon: 'shop',
        items: [
          ...activeEvents.map((e) => ({ id: `event:${e.id}`, label: `🎉 ${L(e.title_ko, e.title_en)}`, enabled: false as const, hint: eventHint(e) })),
          { id: on('friends', () => openFriends()), label: L('친구…', 'Friends…'), icon: 'friends', enabled: logged, ...(pendingFriendRequests() > 0 ? { badge: String(pendingFriendRequests()) } : {}), ...(logged ? {} : { hint: needLogin }) },
          { id: on('market', () => openMarket()), label: L('경매장…', 'Auction house…'), icon: 'shop', enabled: logged, ...(logged ? {} : { hint: needLogin }) },
          { id: 'missions', label: L('오늘의 미션', 'Daily missions'), icon: 'list', enabled: logged, ...(logged ? { children: missionBoard.menuItems(), ...(missionBoard.doneCount() !== null ? { badge: `${missionBoard.doneCount()}/4` } : {}) } : { hint: needLogin }) },
          { id: on('ranking', () => openRanking()), label: L('랭킹…', 'Rankings…'), icon: 'trophy', enabled: logged, ...(logged ? {} : { hint: needLogin }) },
          account,
        ],
      },
      {
        id: 'dev',
        label: L('개발', 'Dev'),
        icon: 'tool',
        items: [
          { id: on('scan', () => void scanOnce()), label: L('지금 검사하기', 'Inspect now'), icon: 'scan', enabled: !egg, hint: scanStatus },
          { id: on('results', () => openResults()), label: L('검사 결과…', 'Inspection results…'), icon: 'list' },
          { id: on('tip', () => offerTip(Date.now(), true)), label: L('오늘의 FE 지식', 'FE tip of the day'), icon: 'bulb', enabled: !egg },
          {
            id: 'tools',
            label: L('검사 도구', 'Inspection tools'),
            icon: 'tool',
            children: [
              {
                id: on('tools:browser', () => {
                  if (openInspectBrowser('about:blank')) say(L('여기서 localhost 주소를 열면 제가 살펴볼게요', 'Open a localhost address here and I will take a look'));
                }),
                label: L('검사용 브라우저 열기', 'Open inspection browser'),
                icon: 'globe',
              },
              { id: on('tools:demo', () => void openDemo()), label: L('검사 체험 (시험 페이지 열기)', 'Try inspection (open demo page)'), icon: 'bug' },
              { id: on('tools:extension', () => openExtensionFolder()), label: L('크롬 확장 폴더 열기 (평소 쓰는 크롬에서 검사)', 'Open Chrome extension folder (inspect in your usual Chrome)'), icon: 'tool' },
              { id: 'tools:info', label: L(`확장 수신 포트 ${FEED_PORT} · 디버그 포트 ${CDP_PORT} · localhost 페이지만 검사`, `Extension port ${FEED_PORT} · debug port ${CDP_PORT} · localhost pages only`), enabled: false },
            ],
          },
        ],
      },
    ],
    tab: lastMenuTab,
    footer: [
      { id: on('settings', () => openSettings()), label: L('설정', 'Settings'), icon: 'gear' },
      news,
      more,
      { id: on('quit', () => app.quit()), label: L('종료', 'Quit'), icon: 'power' },
    ],
    text: { back: L('뒤로', 'Back'), close: L('닫기', 'Close'), empty: L('아직 없어요', 'Nothing yet') },
  };
  menuHandlers = handlers; // 모델과 함께 바뀐다(메뉴를 만들 때마다 새로 채운다)
  return model;
}

/** 트레이 아이콘의 기본(네이티브) 메뉴: 같은 모델을 바꿔서 쓴다. */
function buildMenu(): Menu {
  const model = buildMenuModel();
  const handlers = menuHandlers;
  const toNative = (items: NativeItem[]): Electron.MenuItemConstructorOptions[] =>
    items.map((i) => {
      const { submenu, click, type, ...rest } = i;
      return { ...rest, ...(type ? { type } : {}), ...(submenu ? { submenu: toNative(submenu) } : {}), ...(click ? { click } : {}) } as Electron.MenuItemConstructorOptions;
    });
  return Menu.buildFromTemplate(toNative(toNativeTemplate(model, (id) => handlers.get(id)?.())));
}

// ---- 펫을 우클릭하면 뜨는 도트 스타일 메뉴 창 ----
let menuWin: BrowserWindow | null = null;
let menuModel: MenuModel | null = null;
let menuIdleTimer: ReturnType<typeof setTimeout> | undefined;
const MENU_WIDTH = 320;

/** 메뉴가 지금 화면에 떠 있어야 하는 상태인지. 창 자체는 미리 만들어 숨겨 두고 재사용한다. */
let menuOpen = false;
/** 숨겨 둔 메뉴 창의 페이지가 다 불러와졌는지(그러면 모델을 바로 밀어 넣을 수 있다). */
let menuLoaded = false;

function closeContextMenu(): void {
  clearTimeout(menuIdleTimer);
  menuOpen = false;
  const w = menuWin;
  if (w && !w.isDestroyed() && w.isVisible()) w.hide();
}

/** 메뉴 창을 미리 만들어 숨겨 둔다. 우클릭 때는 모델만 보내고 바로 보여 주기만 하면 된다. */
function warmContextMenu(): void {
  if (menuWin && !menuWin.isDestroyed()) return;
  menuLoaded = false;
  const w = new BrowserWindow({
    width: MENU_WIDTH,
    height: 480,
    x: -10_000,
    y: -10_000,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    show: false,
    webPreferences: { preload: path.join(projectRoot, 'static', 'menu-preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  w.setMenu(null);
  w.setAlwaysOnTop(true, 'screen-saver');
  // 바깥을 누르면(포커스를 잃으면) 숨긴다.
  w.on('blur', () => {
    if (menuWin === w && menuOpen) closeContextMenu();
  });
  w.on('closed', () => {
    if (menuWin === w) {
      menuWin = null;
      menuLoaded = false;
      menuOpen = false;
    }
  });
  w.webContents.on('did-finish-load', () => {
    if (menuWin === w) menuLoaded = true;
    // 불러오는 사이에 우클릭이 이미 있었다면 지금 모델을 보낸다.
    if (menuWin === w && menuOpen && menuModel) w.webContents.send('menu:model', menuModel);
  });
  menuWin = w;
  void w.loadFile(path.join(projectRoot, 'static', 'menu.html'));
}

/** 메뉴 창을 마우스 근처에 놓는다(화면 밖으로 나가지 않게). height 는 화면에 그려진 내용 높이다. */
function placeContextMenu(height: number): void {
  const w = menuWin;
  if (!w || w.isDestroyed()) return;
  const point = menuPoint ?? screen.getCursorScreenPoint();
  const area = screen.getDisplayNearestPoint(point).workArea;
  const h = Math.max(160, Math.min(Math.round(height), area.height - 16));
  const x = Math.min(Math.max(area.x + 4, point.x), area.x + area.width - MENU_WIDTH - 4);
  const y = Math.min(Math.max(area.y + 4, point.y), area.y + area.height - h - 4);
  w.setBounds({ x: Math.round(x), y: Math.round(y), width: MENU_WIDTH, height: h });
}

function openContextMenu(): void {
  closeContextMenu();
  menuPoint = screen.getCursorScreenPoint();
  menuModel = buildMenuModel();
  menuOpen = true;
  warmContextMenu(); // 이미 있으면 그대로 쓴다(창이 사라졌을 때만 다시 만든다)
  const w = menuWin;
  if (!w) return;
  // 아무것도 안 누르고 한참 두면 저절로 닫는다.
  menuIdleTimer = setTimeout(() => closeContextMenu(), 60_000);
  // 페이지가 이미 떠 있으면 모델만 보낸다. 아직이면 did-finish-load 에서 보낸다.
  if (menuLoaded) w.webContents.send('menu:model', menuModel);
}

function trayIcon() {
  const set = spriteSet(pet.speciesId, effectiveStage(stageOf(pet), settings.displayStage));
  // 트레이 아이콘은 32x32 그림 그대로(배율 1)
  const { width, height, data } = frameToRgba(set.frames.idleA, set.palette, 1);
  // Electron 의 비트맵은 BGRA 순서다.
  const bgra = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i += 4) {
    bgra[i] = data[i + 2] ?? 0;
    bgra[i + 1] = data[i + 1] ?? 0;
    bgra[i + 2] = data[i] ?? 0;
    bgra[i + 3] = data[i + 3] ?? 0;
  }
  return nativeImage.createFromBitmap(bgra, { width, height });
}

function updateTray(): void {
  if (!tray) return;
  tray.setImage(trayIcon());
  tray.setContextMenu(buildMenu());
}

/** 창은 펫보다 크다(말풍선·점프 공간). 펫이 창의 아래쪽 가운데에 오도록 창 위치를 정한다. */
function placeWindow(): void {
  if (!win || win.isDestroyed()) return;
  win.setBounds({
    x: Math.round(behavior.x - (WINDOW.width - petSize) / 2),
    y: Math.round(behavior.y - (WINDOW.height - petSize) + (behavior.mode === 'hang' && companionMate.view() ? hangRoom(petSize) : 0)),
    width: WINDOW.width,
    height: WINDOW.height,
  });
}

/** 지금 키우는 동물에게 필요한 연못 자리(필요 없으면 null): 물에서 살거나 오가는 종에게만 있다. 알·친구 집에 맡긴 동안·설정에서 끈 경우는 없다 */
function computePool(): WaterRect | null {
  if (!settings.showWater || awaySitting() || stageOf(pet) === 'egg' || habitatOf(pet.speciesId) === 'land') return null;
  return poolRect(screen.getPrimaryDisplay().workArea, petSize);
}

/** 연못 물 창을 필요할 때 만들고, 자리가 바뀌면 옮기고, 필요 없어지면 닫는다. 펫 창보다 아래에 깔린다. */
function syncWater(): void {
  const pool = computePool();
  currentPool = pool;
  if (!pool) {
    if (waterWin && !waterWin.isDestroyed()) waterWin.close();
    waterWin = null;
    return;
  }
  const bounds = { x: pool.x, y: pool.y - WAVE_PAD, width: pool.width, height: pool.height + WAVE_PAD };
  if (waterWin && !waterWin.isDestroyed()) {
    const b = waterWin.getBounds();
    if (b.x !== bounds.x || b.y !== bounds.y || b.width !== bounds.width || b.height !== bounds.height) waterWin.setBounds(bounds);
    return;
  }
  const w = new BrowserWindow({
    ...bounds,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    hasShadow: false,
    skipTaskbar: true,
    focusable: false,
    show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  w.setAlwaysOnTop(true, 'screen-saver');
  w.setIgnoreMouseEvents(true); // 물은 그림일 뿐이라 클릭이 그대로 아래 창으로 간다
  w.once('ready-to-show', () => {
    w.showInactive();
    win?.moveTop(); // 물은 펫 뒤에 깔려야 한다(펫 창이 위)
  });
  w.on('closed', () => {
    if (waterWin === w) waterWin = null;
  });
  void w.loadFile(path.join(projectRoot, 'static', 'water.html'));
  waterWin = w;
}

function createWindow(): BrowserWindow {
  const w = new BrowserWindow({
    ...WINDOW,
    x: 0,
    y: 0,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    hasShadow: false,
    skipTaskbar: true,
    focusable: false,
    show: false,
    webPreferences: {
      preload: path.join(projectRoot, 'static', 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  w.setAlwaysOnTop(true, 'screen-saver');
  // 투명한 부분은 클릭이 아래 창으로 통과하고, 펫 위에 올라갔을 때만 렌더러가 켠다.
  w.setIgnoreMouseEvents(true, { forward: true });
  w.once('ready-to-show', () => {
    placeWindow();
    w.showInactive();
  });
  void w.loadFile(path.join(projectRoot, 'static', 'index.html'));
  return w;
}

/** 찾은 문제가 있으면 그 자리로 가고, 도착하면 알리고, 다른 일로 끊기면 한동안 미룬다. */
function updateInspection(now: number, dtMs: number): void {
  // 말풍선으로 알려 준 FE 지식을 한참 확인하지 않으면 거둔다.
  if (pendingTip && now >= pendingTip.until) {
    pendingTip = null;
    sendTip();
  }
  // 지식 말풍선이 떠 있는 동안에는 펫이 돌아다니지 않고 그 자리에 서 있는다(확인 버튼을 누를 수 있게).
  if (pendingTip && behavior.mode === 'idle') behavior = { ...behavior, until: now + 1_500 };
  const busy = active !== null || queue.length > 0 || cardWin !== null || drag !== null || pendingTip !== null;
  if (shouldOfferTip({ now, lastTipAt, mode: behavior.mode, stage: stageOf(pet), busy, roomAbove: roomAboveForTip(), everyMs: tipIntervalMs(settings) })) {
    offerTip(now);
  }

  // 선물을 들고 기다리는 동안은 알림 자세를 유지한다(누르거나 상자가 사라지면 풀린다).
  if (giftWin && !giftWin.isDestroyed() && !active && behavior.mode === 'alert') behavior = { ...behavior, until: now + 5_000 };

  if (active) {
    const traveling = behavior.mode === 'run' && behavior.then === 'alert';
    if (behavior.mode === 'alert') {
      if (announcedKey !== active.key) {
        announcedKey = active.key;
        setNotice(active, true);
      }
    } else if (!traveling && !cardWin) {
      progress = snooze(progress, active.key, now);
      persistProgress();
      queue = queue.filter((f) => f.key !== active?.key);
      active = null;
    }
    return;
  }
  const next = queue[0];
  if (!next || drag || cardWin || (giftWin && !giftWin.isDestroyed()) || now - lastInspectAt < INSPECT_GAP_MS) return;
  if (!canInspect(behavior, stageOf(pet)) || awaySitting()) return;

  queue = queue.slice(1);
  active = next;
  lastInspectAt = now;
  const ctx = stepContext(now, dtMs);
  const target = petTargetFor(next, petSize, ctx.areas);
  behavior = goInspect(behavior, ctx, target.x, target.y);
}

/** 산책 중 응가를 하고, 산책이 끝나는 순간 지친 모습과 보상을 알린다. */
function updateStroll(now: number): void {
  const strolling = isStrolling(behavior, now);
  if (strolling && now >= nextPoopAt && !drag && ['walk', 'run', 'idle'].includes(behavior.mode)) {
    behavior = startPoop(behavior, now);
    spawnPoop();
    pet = afterPoop(applyElapsed(pet, now));
    nextPoopAt = now + 15_000 + Math.random() * 15_000;
    persist();
  }
  if (wasStrolling && !strolling && behavior.strollUntil === 0 && !strollCancelled) {
    const result = finishStroll(applyElapsed(pet, now));
    missionReport('care');
    pet = result.pet;
    say(result.message);
    persist();
    updateTray();
    recordGrowth({ kind: 'stroll' });
  }
  if (!strolling) strollCancelled = false;
  wasStrolling = strolling;
}

function tick(lastAt: number): number {
  const now = Date.now();
  if (!win || win.isDestroyed()) return now;

  const cursor = screen.getCursorScreenPoint();
  if (Math.hypot(cursor.x - lastCursor.x, cursor.y - lastCursor.y) > CURSOR_MOVE_PX) {
    lastCursor = cursor;
    lastCursorMoveAt = now;
  }

  const size = petPixelSize(stageOf(pet), settings.petScale);
  if (size !== petSize) {
    behavior = resize(behavior, petSize, size);
    petSize = size;
  }
  syncWater();

  if (drag) {
    behavior = { ...behavior, x: cursor.x - drag.offsetX, y: cursor.y - drag.offsetY };
  } else {
    behavior = step(behavior, stepContext(now, now - lastAt));
  }
  updateInspection(now, now - lastAt);
  updateStroll(now);
  tipShift = Math.round(computeTipShift());
  placeWindow();
  positionGift();
  sendView();

  const hungryDue = now - lastHungryNoticeAt > HUNGRY_NOTICE_MS;
  if (hungryDue && moodOf(applyElapsedInPlace()) === 'hungry' && stageOf(pet) !== 'egg' && !awaySitting()) {
    lastHungryNoticeAt = now;
    say(L('배고파요…', 'I am hungry…'));
  }
  return now;
}

function setupIpc(): void {
  ipcMain.handle('pet:get-view', () => currentView());
  ipcMain.handle('pet:act', (_event, type: unknown) => {
    closeContextMenu();
    if (type === 'touch' || type === 'feed' || type === 'play' || type === 'wash') return act(type).ok;
    return false;
  });
  ipcMain.on('pet:interactive', (_event, value: unknown) => {
    win?.setIgnoreMouseEvents(value !== true, { forward: true });
  });
  ipcMain.on('pet:drag', (_event, phase: unknown) => {
    closeContextMenu();
    if (awaySitting()) return; // 팻말은 끌 수 없다
    const now = Date.now();
    if (phase === 'start') {
      const p = screen.getCursorScreenPoint();
      drag = { offsetX: p.x - behavior.x, offsetY: p.y - behavior.y };
      behavior = carry(behavior, now);
    } else if (drag) {
      drag = null;
      behavior = drop(behavior, now);
    }
    sendView();
  });
  ipcMain.on('pet:context-menu', () => {
    if (!win) return;
    openContextMenu();
  });
  // 도트 메뉴 창: 모델을 주고, 그려진 높이에 맞춰 놓은 뒤 보여 주고, 눌린 항목의 동작을 id 로 실행한다.
  ipcMain.handle('menu:get', () => (menuOpen ? menuModel : null));
  ipcMain.on('menu:ready', (_event, height: unknown) => {
    const w = menuWin;
    if (!w || w.isDestroyed() || !menuOpen) return;
    placeContextMenu(typeof height === 'number' && Number.isFinite(height) ? height : 480);
    w.show();
    w.focus();
    // 개발 확인용: TAMA_MENU_SHOT=<파일.png> 이면 메뉴 창을 그림으로 저장하고 앱을 끝낸다.
    const shot = process.env['TAMA_MENU_SHOT'];
    if (shot && !app.isPackaged) {
      setTimeout(() => {
        void w.webContents.capturePage().then((img) => {
          fs.writeFileSync(shot, img.toPNG());
          app.exit(0);
        });
      }, 600);
    }
  });
  ipcMain.on('menu:resize', (_event, height: unknown) => {
    if (typeof height === 'number' && Number.isFinite(height)) placeContextMenu(height);
  });
  ipcMain.on('menu:tab', (_event, id: unknown) => {
    if (id === 'pet' || id === 'play' || id === 'dev') lastMenuTab = id;
  });
  ipcMain.on('menu:click', (_event, id: unknown) => {
    if (typeof id !== 'string') return;
    const run = menuHandlers.get(id);
    closeContextMenu();
    if (run) setTimeout(run, 0); // 메뉴 창이 닫힌 뒤에 실행한다(열리는 창에 포커스가 가게)
  });
  ipcMain.on('menu:close', () => closeContextMenu());
  ipcMain.handle('card:get', () => {
    if (!active) return null;
    return {
      lesson: lessonFor(active.ruleId, currentLang()),
      quiz: quizFor(active.ruleId, currentLang()),
      lang: currentLang(),
      selector: active.selector,
      detail: active.detail,
      xp: LEARN_XP.confirm,
      bonus: QUIZ_BONUS,
    };
  });
  ipcMain.on('tip:confirm', () => confirmTip());
  ipcMain.on('card:ignore', () => finishCard('ignore'));
  ipcMain.handle('wardrobe:get', () => wardrobeData());
  ipcMain.on('gift:open', (event) => {
    if (giftWin && !giftWin.isDestroyed() && event.sender === giftWin.webContents) resolveGift();
  });
  ipcMain.handle('collection:get', async () => {
    if (auth?.user && serverGame?.ready) packChoices = (await serverGame.packState()) ?? packChoices;
    else packChoices = [];
    return collectionData();
  });
  ipcMain.handle('collection:pull-species', (_e, pack: unknown) => doPullSpecies(pack));
  ipcMain.handle('collection:pull-cosmetic', (_e, pack: unknown) => doPullCosmetic(pack));
  ipcMain.handle('collection:switch', (_event, id: unknown) => {
    if (typeof id !== 'string' || !collection.pets[id]) return { ok: false, message: L('알 수 없는 동물이에요', 'Unknown animal'), view: collectionData() };
    const r = switchPet(id);
    return { ...r, view: collectionData() };
  });
  ipcMain.handle('fusion:get', () => fusionData());
  ipcMain.handle('fusion:pets', (_event, ids: unknown) => doFusePets(ids));
  ipcMain.handle('fusion:cosmetics', (_event, items: unknown) => doFuseCosmetics(items));
  ipcMain.handle('fusion:feed', (_event, target: unknown, foods: unknown) => doFeedPet(target, foods));
  ipcMain.handle('fusion:coupon', (_event, target: unknown, count: unknown) => doUseCoupon(target, count));
  ipcMain.handle('collection:rename', async (_event, id: unknown, name: unknown) => {
    if (typeof id !== 'string' || !collection.pets[id] || typeof name !== 'string') return { ok: false, message: L('알 수 없는 동물이에요', 'Unknown animal'), view: collectionData() };
    let clean = sanitizePetName(name);
    // 서버에 올라간 동물은 서버에도 저장한다(서버가 다듬은 이름을 쓴다). 닿지 않으면 이 PC 에만 저장하고 알려 준다.
    let note = '';
    if (serverOn() && serverGame && serverGame.state?.pets.some((p) => p.id === id)) {
      const r = await serverGame.setPetName(id, clean);
      if (r.ok && typeof r.name === 'string') clean = r.name;
      else note = L(' (서버에는 아직 저장하지 못했어요)', ' (not saved to the server yet)');
    }
    if (id === collection.active) {
      applySettings({ petName: clean }); // 지금 키우는 동물의 이름은 설정이 기준이고, 저장할 때 컬렉션에 반영된다
      persist();
    } else {
      collection = renamePet(collection, id, clean);
      saveCollectionSafe();
    }
    refreshCollection();
    sendView();
    return { ok: true, message: (clean ? L(`이름을 '${clean}'(으)로 바꿨어요`, `Renamed to '${clean}'`) : L('이름을 지웠어요', 'Name cleared')) + note, view: collectionData() };
  });
  ipcMain.handle('collection:set-locked', async (_event, id: unknown, locked: unknown) => {
    if (typeof id !== 'string' || !collection.pets[id] || typeof locked !== 'boolean') return { ok: false, message: L('알 수 없는 동물이에요', 'Unknown animal'), view: collectionData() };
    // 서버에 올라간 동물은 서버도 알아야 판매가 막힌다(서버에 닿지 않으면 바꾸지 않는다)
    if (serverOn() && serverGame && serverGame.state?.pets.some((p) => p.id === id)) {
      const r = await serverGame.setPetLocked(id, locked);
      if (!r.ok) return { ok: false, message: r.message, view: collectionData() };
    }
    collection = setLocked(collection, id, locked);
    saveCollectionSafe();
    refreshCollection();
    return { ok: true, message: locked ? L('잠갔어요', 'Locked') : L('잠금을 풀었어요', 'Unlocked'), view: collectionData() };
  });
  ipcMain.on('collection:close', (event) => BrowserWindow.fromWebContents(event.sender)?.close());
  ipcMain.handle('wardrobe:set', (_event, patch: unknown) => applyWardrobe(patch));
  ipcMain.handle('wardrobe:backgrounds', () => backgroundsView());
  ipcMain.handle('wardrobe:buy-background', (_event, bg: unknown) => backgroundAct('buy_card_background', bg));
  ipcMain.handle('wardrobe:set-background', (_event, bg: unknown) => backgroundAct('set_card_background', bg));
  ipcMain.on('wardrobe:close', () => closeWardrobe());
  ipcMain.handle('results:get', () =>
    buildResults(lastFindings, {
      connected: lastConnected,
      confirmed: new Set(Object.keys(progress.confirmed)),
      snoozedUntil: progress.snoozed,
      settings,
      now: Date.now(),
    }),
  );
  ipcMain.handle('results:ignore', (_event, key: unknown) => {
    if (isKey(key)) applySettings({ ignored: addIgnored(settings.ignored, key) });
  });
  ipcMain.handle('results:unignore', (_event, key: unknown) => {
    if (isKey(key)) applySettings({ ignored: settings.ignored.filter((k) => k !== key) });
  });
  ipcMain.on('results:close', () => closeResults());
  ipcMain.handle('ranking:get', (_event, metric: unknown) => rankingData(metric));
  ipcMain.handle('ranking:set-visible', async (_event, visible: unknown) => {
    if (typeof visible !== 'boolean') return;
    await auth?.serverRpc?.call('set_ranking_visibility', { p_visible: visible });
  });
  ipcMain.on('ranking:close', () => {
    if (rankingWin && !rankingWin.isDestroyed()) rankingWin.close();
  });
  ipcMain.handle('lang:get', () => currentLang());
  const badFriendReq = async (): Promise<{ ok: false; message: string; view: FriendsView }> => ({ ok: false, message: L('잘못된 요청이에요', 'Invalid request'), view: await friendsData() });
  ipcMain.handle('friends:get', () => friendsData());
  ipcMain.handle('friends:request', (_e, login: unknown) => (typeof login === 'string' && login.length > 0 && login.length <= 40 ? friendsAct((g) => g.friendRequest(login)) : badFriendReq()));
  ipcMain.handle('friends:companion', (_e, id: unknown) =>
    id === null || isUuid(id)
      ? friendsAct(async (g) => {
          const r = await g.setCompanion(id);
          if (r.ok) {
            await refreshCompanion();
            if (id) setTimeout(() => void companionLoop(), 2_000);
          }
          return r.ok ? { ok: true, message: id ? L('🐾 이제 친구 펫이 내 펫 옆을 따라다녀요', "🐾 The friend's pet now follows your pet") : L('친구 펫을 돌려보냈어요', "The friend's pet went home") } : r;
        })
      : badFriendReq(),
  );
  ipcMain.handle('friends:respond', (_e, id: unknown, accept: unknown) => (isUuid(id) ? friendsAct((g) => g.friendRespond(id, accept === true)) : badFriendReq()));
  ipcMain.handle('friends:remove', (_e, id: unknown) => (isUuid(id) ? friendsAct((g) => g.friendRemove(id)) : badFriendReq()));
  ipcMain.handle('friends:wave', (_e, id: unknown) =>
    isUuid(id)
      ? friendsAct(async (g) => {
          const r = await g.friendWave(id);
          if (r.ok) missionReport('social');
          return r.ok && r.result ? { ok: true, message: friendReward(r.result, L('👋 인사했어요!', '👋 Waved!')) } : { ok: false, message: r.message };
        })
      : badFriendReq(),
  );
  ipcMain.handle('friends:gift', (_e, id: unknown) =>
    isUuid(id)
      ? friendsAct(async (g) => {
          const r = await g.friendGift(id);
          if (r.ok) missionReport('social');
          if (!r.ok || !r.result) return { ok: false, message: r.message };
          // 선물한 쪽의 혜택: 펫이 뿌듯해서 경험치를 받는다(뽑기권은 주고받아도 늘지 않도록 뽑기권이 아니라 경험치로 준다).
          const login = friendsCache.find((f) => f.friendship_id === id)?.login ?? L('친구', 'your friend');
          const gained = gainXp(applyElapsedInPlace(), FRIEND_GIFT_XP);
          pet = gained.pet;
          const sent = L(giftSentText(login, gained.note), `🎟️ Ticket sent to ${login}! Their pet will let them know. Feeling proud: XP +${FRIEND_GIFT_XP}${gained.note ? ' · ' + gained.note : ''}`);
          return { ok: true, message: friendReward(r.result, sent) };
        })
      : badFriendReq(),
  );
  // ---- 펫 맡아주기(기능이 꺼져 있으면 모두 거절한다) ----
  const sittingOff = () => badFriendReq();
  ipcMain.handle('friends:sitting-request', (_e, id: unknown, as: unknown) =>
    sittingOn() && isUuid(id) && (as === 'owner' || as === 'sitter')
      ? friendsAct(async (g) => {
          if (as === 'owner' && !canHandOver()) return { ok: false, message: L('지금은 펫을 맡길 수 없어요(알이거나 이미 맡기는 중이에요)', 'You cannot hand over your pet right now (egg, or already handed over)') };
          const r = await g.sittingRequest(id, as, as === 'owner' ? ownerPetState() : undefined);
          return r.ok ? { ok: true, message: as === 'owner' ? L('🏠 맡아 달라고 부탁했어요. 친구가 수락하면 시작해요', '🏠 Asked your friend to look after your pet') : L('🤝 돌봐 주겠다고 제안했어요. 친구가 수락하면 시작해요', '🤝 Offered to look after their pet') } : r;
        })
      : sittingOff(),
  );
  ipcMain.handle('friends:sitting-respond', (_e, id: unknown, accept: unknown) =>
    sittingOn() && isUuid(id) && typeof accept === 'boolean'
      ? friendsAct(async (g) => {
          const s = sittingsCache.find((x) => x.id === id);
          sittingMine.add(id);
          // 내가 주인이고 돌보미가 제안한 요청을 수락하면, 그 순간의 내 펫 상태를 보낸다
          const r = await g.sittingRespond(id, accept, accept && s?.role === 'owner' ? ownerPetState() : undefined);
          if (!r.ok) return r;
          return { ok: true, message: accept ? L('수락했어요! 맡기기가 시작돼요', 'Accepted! It starts now') : L('거절했어요', 'Declined') };
        })
      : sittingOff(),
  );
  ipcMain.handle('friends:sitting-cancel', (_e, id: unknown) =>
    sittingOn() && isUuid(id)
      ? friendsAct(async (g) => {
          sittingMine.add(id);
          const r = await g.sittingCancel(id);
          return r.ok ? { ok: true, message: L('요청을 거뒀어요', 'Request withdrawn') } : r;
        })
      : sittingOff(),
  );
  ipcMain.handle('friends:sitting-care', (_e, id: unknown, kind: unknown) =>
    sittingOn() && isUuid(id) && (kind === 'touch' || kind === 'feed' || kind === 'play' || kind === 'wash')
      ? friendsAct(async (g) => {
          const r = await g.sittingCare(id, kind as CareKind);
          if (!r.ok) return r;
          const d = r.data as { sitter_xp?: number; friend?: { granted: number; level: number; leveled_up?: boolean; tickets_each?: number } } | undefined;
          const xp = d?.sitter_xp ?? 0;
          let note = '';
          if (xp > 0) {
            const gained = gainXp(applyElapsedInPlace(), xp);
            pet = gained.pet;
            note = gained.note;
          }
          const base = L(`친구의 펫을 돌봤어요!${xp > 0 ? ` 경험치 +${xp}` : ''}${note ? ' ·' + note : ''}`, `You looked after your friend's pet!${xp > 0 ? ` XP +${xp}` : ''}`);
          return { ok: true, message: d?.friend ? friendReward(d.friend, base) : base };
        })
      : sittingOff(),
  );
  ipcMain.handle('friends:sitting-end', (_e, id: unknown) =>
    sittingOn() && isUuid(id)
      ? friendsAct(async (g) => {
          sittingMine.add(id);
          const r = await g.sittingEnd(id);
          return r.ok ? { ok: true, message: L('맡기기를 마쳤어요', 'Finished') } : r;
        })
      : sittingOff(),
  );
  ipcMain.on('friends:close', () => {
    if (friendsWin && !friendsWin.isDestroyed()) friendsWin.close();
  });
  const badMarket = () => marketData().then((view) => ({ ok: false, message: L('잘못된 요청이에요', 'Invalid request'), view }));
  const kinds = ['accessory', 'variant', 'neck', 'effect', 'prop'];
  ipcMain.handle('market:buy-cosmetic', (_e, id: unknown) => (isUuid(id) ? marketAct('buy_cosmetic_listing', { p_listing_id: id }, L('샀어요! 내 꾸미기에 들어왔어요', 'Bought! It is in your wardrobe now')) : badMarket()));
  ipcMain.handle('market:cancel-cosmetic', (_e, id: unknown) => (isUuid(id) ? marketAct('cancel_cosmetic_listing', { p_listing_id: id }, L('판매를 내렸어요', 'Listing removed')) : badMarket()));
  ipcMain.handle('market:sell-cosmetic', (_e, kind: unknown, item: unknown, price: unknown) =>
    typeof kind === 'string' && kinds.includes(kind) && typeof item === 'string' && /^[a-z]{2,20}$/.test(item) && typeof price === 'number' && Number.isInteger(price)
      ? marketAct('create_cosmetic_listing', { p_kind: kind, p_item: item, p_price: price }, L('경매장에 올렸어요. 팔리면 게임머니가 들어와요', 'Listed! You get game money when it sells'))
      : badMarket(),
  );
  ipcMain.handle('friends:cosmetics', async () => {
    const r = await auth?.serverRpc?.call<Array<{ kind: string; item_id: string; tradable: boolean; listing_id: string | null }>>('my_cosmetics');
    return (r?.data ?? []).filter((c) => c.tradable && !c.listing_id).map((c) => ({ kind: c.kind, item: c.item_id, name: cosmeticName(c.kind as CosmeticKind, c.item_id), rarity: cosmeticRarity(c.kind as CosmeticKind, c.item_id) }));
  });
  ipcMain.handle('friends:gift-cosmetic', (_e, id: unknown, kind: unknown, item: unknown) =>
    isUuid(id) && typeof kind === 'string' && kinds.includes(kind) && typeof item === 'string' && /^[a-z]{2,20}$/.test(item)
      ? friendsAct(async (g) => {
          const r = await g.friendGiftCosmetic(id, kind, item);
          return r.ok && r.result ? { ok: true, message: friendReward(r.result, L('🎀 꾸미기를 선물했어요!', '🎀 Cosmetic sent!')) } : { ok: false, message: r.message };
        })
      : badFriendReq(),
  );
  ipcMain.handle('market:get', () => marketData());
  // 뽑기권 사기: 1장 = 100 게임머니(서버가 정한다), 하루 제한 없음, 한 번에 1~1,000장
  ipcMain.handle('market:buy-tickets', (_event, n: unknown) =>
    typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 1000
      ? marketAct('buy_tickets', { p_count: n }, L(`뽑기권 ${n}장을 샀어요! (게임머니 -${(n * 100).toLocaleString('ko-KR')})`, `Bought ${n} ticket(s)! (Game money -${(n * 100).toLocaleString('en-US')})`))
      : marketData().then((view) => ({ ok: false, message: L('1~1,000 사이의 정수로 써 주세요', 'Enter a whole number from 1 to 1,000'), view })),
  );
  ipcMain.handle('market:buy', (_event, id: unknown) => (isUuid(id) ? marketAct('buy_listing', { p_listing_id: id }, L('샀어요! 내 컬렉션에 들어왔어요', 'Bought! It is in your collection now')) : marketData().then((view) => ({ ok: false, message: L('잘못된 요청이에요', 'Invalid request'), view }))));
  ipcMain.handle('market:cancel', (_event, id: unknown) => (isUuid(id) ? marketAct('cancel_listing', { p_listing_id: id }, L('판매를 내렸어요', 'Listing removed')) : marketData().then((view) => ({ ok: false, message: L('잘못된 요청이에요', 'Invalid request'), view }))));
  ipcMain.handle('market:sell', (_event, id: unknown, price: unknown) =>
    isUuid(id) && typeof price === 'number' && Number.isInteger(price)
      ? marketAct('create_listing', { p_pet_id: id, p_price: price }, L('경매장에 올렸어요. 팔리면 게임머니가 들어와요', 'Listed! You get game money when it sells'))
      : marketData().then((view) => ({ ok: false, message: L('가격은 1~1,000,000 사이의 정수로 써 주세요', 'Enter a whole-number price from 1 to 1,000,000'), view })),
  );
  ipcMain.on('market:close', () => {
    if (marketWin && !marketWin.isDestroyed()) marketWin.close();
  });
  ipcMain.handle('codex:get', () => buildCodex(growth, growthCtx(), Date.now()));
  ipcMain.on('codex:close', () => closeCodex());
  ipcMain.handle('settings:get', () => settings);
  ipcMain.handle('settings:set', (_event, patch: unknown) => applySettings(patch));
  ipcMain.handle('app:version', () => app.getVersion());
  ipcMain.handle('update:check', async () => (updates ? updates.check(true) : L('설치한 앱에서만 업데이트를 확인해요', 'Updates are checked in the installed app only')));
  ipcMain.on('settings:close', () => closeSettings());
  // 사라진 말풍선을 hover 로 다시 띄운 뒤 펫을 누르면, 그 문제의 배움 카드를 연다.
  ipcMain.on('notice:open', () => {
    if (!notice || cardWin) return;
    if (active?.key !== notice.key) {
      queue = queue.filter((f) => f.key !== notice?.key);
      active = notice;
    }
    openCard();
  });
  ipcMain.on('card:confirm', (_event, choice: unknown) =>
    finishCard('confirm', typeof choice === 'number' ? choice : null),
  );
  ipcMain.on('card:later', () => finishCard('later'));
}

/** 스모크 실행: 렌더러가 에러 없이 뜨는지만 확인하고 종료한다. */
function runSmoke(w: BrowserWindow): void {
  const errors: string[] = [];
  w.webContents.on('console-message', (event) => {
    const details = event as unknown as { level?: string; message?: string };
    if (details.level === 'error') errors.push(details.message ?? '');
  });
  w.webContents.once('did-finish-load', () => {
    setTimeout(() => {
      void w.webContents
        .executeJavaScript('window.__petReady === true')
        .then((ready: boolean) => {
          const ok = ready && errors.length === 0;
          console.log(ok ? 'SMOKE_OK' : `SMOKE_FAIL ready=${String(ready)} errors=${JSON.stringify(errors)}`);
          app.exit(ok ? 0 : 1);
        })
        .catch((error: unknown) => {
          console.log(`SMOKE_FAIL ${String(error)}`);
          app.exit(1);
        });
    }, 1_500);
  });
}

// 로그인 딥링크(desktop-tamagotchi://)를 이 앱이 받도록 등록한다. 개발 실행(electron .)은 실행 경로를 같이 알려야 한다.
if (app.isPackaged) app.setAsDefaultProtocolClient(AUTH_SCHEME);
else if (process.defaultApp && process.argv[1]) app.setAsDefaultProtocolClient(AUTH_SCHEME, process.execPath, [path.resolve(process.argv[1])]);

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // 윈도우·리눅스: 딥링크는 두 번째 실행의 인자로 오고, 맥은 open-url 로 온다.
  app.on('second-instance', (_e, argv) => {
    const url = argv.find((a) => a.startsWith(AUTH_SCHEME + '://'));
    if (url) void handleAuthUrl(url);
  });
  app.on('open-url', (event, url) => {
    event.preventDefault();
    void handleAuthUrl(url);
  });
  app.whenReady().then(() => {
    auth = new AuthService({
      config: { url: process.env.PET_SUPABASE_URL ?? BACKEND.url, anonKey: process.env.PET_SUPABASE_ANON_KEY ?? BACKEND.anonKey },
      storage: new EncryptedFileStorage(path.join(app.getPath('userData'), 'auth.bin'), {
        // 사용 중단된 동기 함수 대신 비동기 함수를 쓴다. 예전 버전이 동기 함수로 암호화해 둔 파일은 비동기 복호화가 못 읽으면
        // 동기 함수로 한 번 읽고(로그아웃되지 않게), 다음 저장 때 비동기 방식으로 다시 암호화된다.
        isAvailable: () => safeStorage.isAsyncEncryptionAvailable(),
        encrypt: (t) => safeStorage.encryptStringAsync(t),
        decrypt: async (b) => {
          try {
            return (await safeStorage.decryptStringAsync(b)).result;
          } catch {
            return safeStorage.decryptString(b);
          }
        },
      }),
      openExternal: (u) => shell.openExternal(u),
    });
    auth.onChange((user) => {
      tray?.setContextMenu(buildMenu());
      if (user) void accountSync?.reconcile(user.id).then(() => activateServer());
      else serverGame?.deactivate();
    });
    auth.onCallbackResult(announceAuth);
    const rpc = auth.syncRpc;
    if (rpc) {
      accountSync = new AccountSync({
        rpc,
        dir: app.getPath('userData'),
        appVersion: app.getVersion(),
        device: os.hostname().slice(0, 60),
        flush: () => {
          persist();
          persistProgress();
        },
        ask: askSyncChoice,
        // 받아 온 저장분을 파일에 쓴 직후 바로 끝낸다(종료 처리가 낡은 메모리 상태를 다시 쓰지 않게 app.exit 를 쓴다).
        restartWithNewSave: () => {
          app.relaunch();
          app.exit(0);
        },
        say: (t) => say(t),
      });
      auth.onIssue = (kind) => errorReporter.record(kind);
      setInterval(() => void errorReporter.flush(), 10 * 60_000);
      serverGame = new ServerGame(auth.serverRpc!, app.getPath('userData'), app.getVersion());
      setInterval(() => {
        if (auth?.user) void accountSync?.tick(auth.user.id);
        void flushServerGrants();
      }, 10 * 60_000);
      setInterval(() => void syncGithubCommits(false), 60 * 60_000);
      setInterval(() => void checkSales(), 5 * 60_000);
      setInterval(() => void checkCosmeticTrades(), 5 * 60_000);
      setInterval(() => void companionLoop(), 10 * 60_000);
      setInterval(() => void refreshCompanion(), 2 * 60_000); // 친구가 동물을 바꿨으면 금방 보이게
      setInterval(() => void syncPetProgress(), 5 * 60_000);
      setInterval(() => pollSittings(), 30_000);
      setInterval(() => void checkFriendHighlights(), 5 * 60_000);
      setInterval(() => void refreshEvents(), 10 * 60_000);
      setInterval(() => void loadMissions(), 10 * 60_000); // 날짜가 바뀌면 새 미션을 읽어 온다
      setInterval(() => void refreshFriends(true), 5 * 60_000);
      setInterval(() => void pushCardExtras(), 6 * 3_600_000); // 날짜가 바뀌면 다시 보낸다
    }
    void auth.restore();
    const startUrl = process.argv.find((a) => a.startsWith(AUTH_SCHEME + '://'));
    if (startUrl) setTimeout(() => void handleAuthUrl(startUrl), 2_000);
    savePath = path.join(app.getPath('userData'), 'pet.json');
    progressPath = path.join(app.getPath('userData'), 'progress.json');
    progress = loadProgress(progressPath);
    settingsPath = path.join(app.getPath('userData'), 'settings.json');
    settings = loadSettings(settingsPath);
    growthPath = path.join(app.getPath('userData'), 'growth.json');
    growth = loadGrowth(growthPath);
    newsPath = path.join(app.getPath('userData'), 'news.json');
    const now = Date.now();
    lastTipAt = now;
    // 컬렉션이 없으면(처음 실행이거나 예전 버전에서 올라온 경우) 지금 펫과 이미 열어 둔 동물로 만든다.
    // 처음 실행하면 임의의 종이 든 알로 시작한다. 알은 쓰다듬으면 부화한다.
    collectionPath = path.join(app.getPath('userData'), 'collection.json');
    const loadedCollection = loadCollection(collectionPath);
    const starter = loadPet(savePath) ?? createPet(randomSpecies(), now);
    collection = loadedCollection ?? migrateCollection(starter, growth.achievements, now, settings.petName);
    // 업데이트해서 처음 켠 사용자에게는 뽑기권을 선물한다(처음 설치한 사용자는 시작 선물이 있으니 버전만 기억한다).
    let updateGift = 0;
    if (app.isPackaged) {
      if (!loadedCollection) {
        collection = { ...collection, appVersion: app.getVersion() };
      } else {
        const gift = claimUpdateGift(collection, app.getVersion());
        collection = gift.collection;
        updateGift = gift.tickets;
      }
    }
    const startPet = activeOwned(collection);
    pet = startPet ? applyElapsed(startPet.pet, now) : eggPlaceholder(now); // 가진 동물이 없으면 알 자리표시자
    shownPetId = startPet?.id ?? '';
    if (startPet?.look) applySettings({ ...startPet.look }); // 저장된 그 동물의 꾸미기가 있으면 그것이 기준이다(없으면 지금 설정이 이 동물의 꾸미기가 된다)
    dropLostCosmetics(); // 지난 버전에서 잘못 열려 있던 꾸미기(안 가진 색 등)를 입고 있으면 벗긴다
    persist();
    if (updateGift > 0) setTimeout(() => announceTickets(L(`새 버전으로 업데이트해 줘서 고마워요! 뽑기권 +${updateGift}장`, `Thanks for updating! +${updateGift} ticket(s)`)), 5_000);
    if (!loadedCollection) {
      setTimeout(() => say(`🎟 새 기능! 뽑기권 ${collection.tickets}장을 드렸어요.\n메뉴의 '뽑기…'에서 새 동물을 뽑아 보세요`), 6_000);
    }
    lastUptimeAt = Date.now();
    // 돌아온 펫의 결과를 합치다 앱이 꺼졌으면 이어서 합친다(기능이 꺼져 있어도 잃지 않게 항상 본다)
    setTimeout(() => {
      const pending = loadPending(app.getPath('userData'));
      if (pending) finishReturn(pending);
    }, 3_000);
    setInterval(() => accrueUptime(), 60_000);
    // 개발 확인용: TAMA_GIFT_SOON=1 이면 켠 지 10초 뒤에 첫 선물이 온다(하루 한도는 그대로 적용).
    nextGiftAt = Date.now() + (process.env['TAMA_GIFT_SOON'] === '1' ? 10_000 : nextGiftDelayMs(Math.random, true));
    setInterval(() => maybeOfferGift(Date.now()), 60_000);
    setInterval(() => maybeOpenFriendGift(), 60_000); // 알이었거나 바빠서 못 가져온 친구 선물을 다시 시도한다
    setTimeout(() => checkDaily(), 9_000);
    // 개발 확인용: TAMA_OPEN_MENU=1 이면 켠 지 4초 뒤에 우클릭 메뉴를 연다.
    if (process.env['TAMA_OPEN_MENU'] === '1' && !app.isPackaged) setTimeout(() => openContextMenu(), 4_000);
    setTimeout(() => recordGrowth({ kind: 'sync' }), 12_000); // 이미 조건을 채운 업적(예전 사용자) 확인
    setInterval(() => checkDaily(), 30 * 60_000);

    petSize = petPixelSize(stageOf(pet), settings.petScale);
    const first = screen.getPrimaryDisplay().workArea;
    behavior = createBehavior(first.x + first.width - petSize - 80, first.y + first.height - petSize, now);
    lastCursor = screen.getCursorScreenPoint();
    lastCursorMoveAt = now;

    setupIpc();
    win = createWindow();
    warmContextMenu(); // 우클릭 메뉴 창을 미리 만들어 둬서 첫 우클릭부터 바로 뜬다
    tray = new Tray(trayIcon());
    tray.setToolTip('Dotchi Pet');
    tray.setContextMenu(buildMenu());
    if (SMOKE) runSmoke(win);

    let lastAt = Date.now();
    setInterval(() => {
      lastAt = tick(lastAt);
    }, TICK_MS);
    setInterval(() => {
      pet = applyElapsed(pet, Date.now());
      persist();
    }, SAVE_MS);

    void startFeedServer(extensionFeed, FEED_PORT, Date.now, (e) => console.error('확장 수신 서버를 열지 못했습니다', e.message)).then((s) => {
      feedServer = s;
    });
    setTimeout(() => void scanOnce(), 3_000);
    scheduleScan();
    setupUpdates();
    setupNews();
  });

  app.on('before-quit', () => {
    void errorReporter.flush(); // 끝나기 전에 한 번 더 보낸다(오래 기다리지 않는다)
    if (savePath && pet) persist();
    macUpdater?.installOnQuit(); // 받아 둔 새 버전이 있으면 끝나는 순간 교체한다(맥)
    void demoServer?.close();
    feedServer?.close();
    for (const w of poopWins) if (!w.isDestroyed()) w.destroy();
    if (menuWin && !menuWin.isDestroyed()) menuWin.destroy();
    closeGift();
  });
  // 창이 하나뿐이고 트레이로 끝낼 수 있으므로, 창이 닫혀도 앱은 유지한다.
  app.on('window-all-closed', () => {});
}
