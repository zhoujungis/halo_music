import { PlayerState, PlayerEvent, PlayerStateMachine } from "./js/fsm.js?v=3.0.1";
import {
  openOfflineDb,
  idbRequest,
  readOfflineTrack,
  saveOfflineTrack,
  deleteOfflineTrack,
  listAllOfflineTracks,
  readOfflineLibraryMirror,
  writeOfflineLibraryMirror,
  rememberOfflineLibrary,
  forgetOfflineLibrary,
  loadLocalQueue,
  saveLocalQueue,
  loadLocalLibrary,
  saveLocalLibrary,
  loadTheme,
  saveTheme,
  OFFLINE_DB_NAME,
  OFFLINE_DB_VERSION,
  OFFLINE_STORE,
  OFFLINE_COVER_CACHE,
  OFFLINE_LIBRARY_KEY,
  LIBRARY_STORAGE_KEY,
  PLAY_QUEUE_STORAGE_KEY,
  THEME_STORAGE_KEY
} from "./js/storage.js?v=3.0.1";
import { setupParticles, setupRipple } from "./js/particles.js?v=3.0.1";
import { parseLRC, updateMobileLyricWindow, scrollLyricLineIntoView } from "./js/lyrics.js?v=3.0.1";
import { AudioAnalyser, SleepTimer } from "./js/player.js?v=3.0.1";
import { encodeQrMatrix } from "./js/qrcode.js?v=3.0.1";
(function(){
    const APP_VERSION = document.querySelector('meta[name="app-version"]')?.content || '0.0.0';
    const ANDROID_UPDATE_STORAGE_KEY = 'halo-music-android-update-dismissed';

    const STROKE_ICON_ATTRS = 'class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';
    const ICONS = Object.freeze({
      play: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9.2 5.8c0-1 1.1-1.6 1.9-1.1l8.8 6.2c.7.5.7 1.7 0 2.2l-8.8 6.2c-.8.5-1.9-.1-1.9-1.1V5.8Z" fill="currentColor"/></svg>',
      pause: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="7.2" y="5" width="3.6" height="14" rx="1.8" fill="currentColor"/><rect x="13.2" y="5" width="3.6" height="14" rx="1.8" fill="currentColor"/></svg>',
      queue: `<svg ${STROKE_ICON_ATTRS}><path d="M4 7h13M4 12h13M4 17h8"/><circle cx="18.5" cy="16.5" r="2.6"/><path d="M18.5 15.2v2.6M17.2 16.5h2.6"/></svg>`,
      heart: `<svg ${STROKE_ICON_ATTRS}><path d="M12 20s-7-4.4-7-9a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 4.6-7 9-7 9Z"/></svg>`,
      plus: `<svg ${STROKE_ICON_ATTRS}><circle cx="12" cy="12" r="8.5"/><path d="M12 8.5v7M8.5 12h7"/></svg>`,
      remove: `<svg ${STROKE_ICON_ATTRS}><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>`,
      retry: `<svg ${STROKE_ICON_ATTRS}><path d="M19 12a7 7 0 1 1-2.1-5"/><path d="M19 4.5V9h-4.5"/></svg>`,
      download: `<svg ${STROKE_ICON_ATTRS}><path d="M12 4.5v9.2"/><path d="m8.4 10.6 3.6 3.6 3.6-3.6"/><path d="M5.5 18.8h13"/></svg>`,
      note: `<svg ${STROKE_ICON_ATTRS}><path d="M9 18V6.5l9-2v11.2"/><ellipse cx="6.8" cy="18" rx="2.6" ry="2.1"/><ellipse cx="15.8" cy="15.7" rx="2.6" ry="2.1"/></svg>`,
      spark: `<svg ${STROKE_ICON_ATTRS}><path d="M12 3.5l1.8 4.7 4.7 1.8-4.7 1.8L12 16.5l-1.8-4.7L5.5 10l4.7-1.8L12 3.5Z"/><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z"/></svg>`
    });
    function playIcon(playing){
      return playing ? ICONS.pause : ICONS.play;
    }
    function setPlayIcon(button, playing){
      if(button)button.innerHTML=playIcon(playing);
    }

    const translations = {
      zh: {
        appTitle:"Halo音乐",
        searchTitle:"歌曲搜索",
        searchButton:"搜索",
        searchStatusIdle:"搜索即可播放 · 登录后可收藏与同步歌单",
        searchStatusSearching:"正在搜索中…",
        searchStatusDone:"搜索完成。",
        searchStatusNoSource:"请至少选择一个音乐源。",
        searchBatchNoResults:"暂无搜索结果",
        searchBatchSelectAll:"全选",
        searchBatchUnselectAll:"取消全选",
        searchBatchFavorite:"加入收藏",
        searchBatchPlaylist:"加入歌单",
        searchBatchNeedSelection:"请先选择歌曲。",
        searchBatchFavoriteResult:"已收藏 {added} 首歌曲",
        searchBatchPlaylistTitle:"批量保存到歌单",
        searchBatchPlaylistDescription:"选择歌单保存已选歌曲（已存在的歌曲会自动跳过）",
        searchBatchPlaylistSaved:"已保存 {added} 首",
        playerTitle:"正在播放",
        playerStatusIdle:"空闲",
        playerStatusLoading:"加载音源中…",
        playerStatusPlaying:"播放中",
        playerStatusPaused:"已暂停",
        playerStatusBuffering:"缓冲中…",
        playerStatusError:"播放失败",
        lyricsEmpty:"暂无歌词，试着播放一首支持歌词的歌曲。",
        playlistTitle:"播放列表",
        tabResults:"正在播放",
        tabFavorites:"收藏",
        tabCustomLists:"歌单",
        playlistInfoResults:"正在播放列表",
        playlistInfoFavorites:"收藏列表",
        playlistInfoPlaylist:"歌单",
        libraryLoginTitle:"登录后查看收藏与歌单",
        libraryLoginDescription:"搜索和播放无需登录；登录后会同步收藏与歌单到你的账号",
        libraryEmptyFavoritesTitle:"还没有收藏歌曲",
        libraryEmptyFavoritesDescription:"去搜索页发现喜欢的音乐",
        libraryEmptyPlaylistsTitle:"还没有自建歌单",
        libraryEmptyPlaylistsDescription:"创建一张歌单，把喜欢的歌收在一起",
        libraryLoginAction:"登录 / 注册",
        libraryBrowseAction:"去搜索",
        libraryCreateAction:"新建",
        mobileImportAction:"导入",
        mobileExportAction:"导出",
        saveToPlaylistTitle:"保存到歌单",
        saveToPlaylistDescription:"选择一张歌单保存当前歌曲",
        saveToPlaylistEmpty:"还没有歌单，先创建一张吧",
        playlistAlreadyContains:"已保存",
        playlistOpenLabel:"打开歌单",
        newPlaylist:"新建歌单",
        queueAdd:"加入播放列表",
        queueRemove:"从播放列表移除",
        queueEmpty:"播放列表为空",
        queueClear:"清空播放列表",
        toastQueueCleared:"播放列表已清空",
        confirmClearQueue:"确定要清空播放列表吗？",
        importPlaylist:"导入歌单",
        modalImportPlaylistTitle:"导入平台歌单",
        modalImportPlaylistDesc:"粘贴歌单分享文本或链接，系统会自动识别平台并导入歌曲。",
        importPlaylistPlaceholder:"粘贴分享文本或歌单链接…",
        importPlaylistNote:"仅支持公开歌单；大型 QQ 歌单最多导入前 1200 首。",
        importPlaylistFile:"从 JSON 文件导入",
        importPlaylistConfirm:"开始导入",
        importPlaylistLoading:"正在解析歌单…",
        providerNeteaseFull:"网易云音乐",
        providerQishuiFull:"汽水音乐",
        providerQQFull:"QQ 音乐",
        exportPlaylist:"导出歌单",
        deletePlaylist:"删除歌单",
        removeFromPlaylist:"从歌单移除",
        footerText:"本站仅作为学习演示，音乐版权归各平台与原作者所有。",
        toastAddedFavorite:"已加入收藏",
        toastRemovedFavorite:"已从收藏移除",
        toastAddedToPlaylist:"已添加到歌单",
        toastAlreadyInList:"该歌曲已在当前列表里~",
        toastNoMore:"已经没有更多搜索结果啦~",
        toastSearchError:"搜索时发生了一点小错误，请稍后再试。",
        toastPlayError:"播放失败，请稍后再试。",
        toastAutoSkipNext:"播放失败，已自动切换下一首。",
        toastNeteaseFallback:"QQ 音乐暂无可用音源，已切换网易云音频",
        toastPreviewSwap:"免费音源只有试听，已切换完整音源",
        toastNeteaseFallbackError:"QQ 与网易云都没有可播放的版本，请稍后再试",
        downloadTitle:"下载当前歌曲",
        aboutTitle:"关于本站",
        privacyTitle:"隐私政策",
        disclaimerTitle:"免责声明",
        infoClose:"关闭",
        toastDownloadLogin:"登录后才能下载歌曲",
        toastDownloadQuota:"今日该平台下载额度已用完",
        toastDownloadError:"下载失败，请稍后再试",
        toastDownloadStarted:"已开始下载",
        toastDownloadStartedRemaining:"已开始下载，今日该平台剩余 {remaining} 首",
        toastLocalTrack:"这首歌已经在本地下载目录里，正在播放本地文件",
        toastLocalFallback:"本地文件无法播放，已切回在线音源",
        toastLyricStyleSwitched:"已切换歌词炫酷效果。",
        toastPlaylistCreated:"歌单创建成功。",
        toastPlaylistDeleted:"歌单已删除。",
        toastTrackRemovedFromPlaylist:"已从歌单移除。",
        confirmDeletePlaylist:"确定要删除这个歌单吗？",
        confirmRemoveTrack:"确定要从歌单中移除这首歌吗？",
        toastPlaylistImported:"导入完成",
        toastPlaylistImportEmpty:"导入文件里没有可用歌单或收藏。",
        toastPlaylistImportError:"导入失败，请确认文件是本站导出的 JSON。",
        toastPlaylistExported:"已导出歌单文件。",
        toastPlaylistExportEmpty:"暂无可导出的歌单。",
        toastPlaylistEmpty:"当前歌单为空，先添加几首歌吧~",
        toastPlaymodeList:"播放模式：列表循环",
        toastPlaymodeSingle:"播放模式：单曲循环",
        toastPlaymodeShuffle:"播放模式：随机播放",
        toastNeedPlaylistSelected:"请先选择一个歌单。",
        toastNoCurrentTrack:"当前没有正在播放的歌曲。",
        sourceNetease:"网易云",
        sourceQQ:"QQ音乐",
        sourceBilibili:"哔哩哔哩",
        sourceQishui:"汽水音乐",
        sourceJoox:"QQ音乐",
        sourceKuwo:"酷我音乐",
        sourceMigu:"咪咕音乐",
        modalNewPlaylistTitle:"新建歌单",
        modalNewPlaylistDesc:"给你的歌单取一个可爱的名字吧～",
        modalConfirm:"确定",
        modalCancel:"取消",
        clientDownloadTitle:"下载",
        clientDownloadClose:"关闭下载",
        clientDownloadDesc:"下载 HALO Music 桌面端或安卓客户端。",
        iosGuideDesc:"iPhone 不需要安装包：把本站添加到主屏幕，就能像 App 一样全屏使用。",
        iosAlreadyInstalled:"你已经把 HALO Music 添加到主屏幕了，直接从桌面图标打开即可。",
        iosNotSafariTip:"当前不是 Safari：请点右上角「…」选择「在 Safari 中打开」，再按下面的步骤添加。",
        iosStep1Title:"点底部工具栏的「分享」",
        iosStep1Desc:"就是那个方框加向上箭头的按钮。",
        iosStep2Title:"在菜单里选「添加到主屏幕」",
        iosStep2Desc:"菜单可能需要往下滑一点才能看到。",
        iosStep3Title:"点右上角「添加」",
        iosStep3Desc:"桌面就会出现 Halo音乐 图标，点开是全屏的。"
      }
    };

    const state = {
      enabledSources:{netease:true, qq:true, kuwo:true, migu:true},
      perSourceLimit:30,
      perSourceCurrentLimit:{netease:30, qq:30, kuwo:100, migu:20},
      perSourcePage:{netease:1, qq:1, kuwo:1, migu:1},

      searchKeyword:'',
      searchResults:[],
      searchSelectMode:false,
      trackMap:new Map(),
      favorites:[],
      playlists:[],
      playQueue:[],
      currentTrack:null,
      playContext:{type:'results',index:-1,playlistId:null},
      playMode:'list',
      isPlaying:false,
      lyricLines:[],
      currentLyricIndex:-1,
      searchInProgress:false,
      noMoreResults:false,
      lyricsAlt:false,
      muted:false,
      isAuthenticated:false,
      profileName:'',
      mobilePlaylistDetailId:null,
      selectedSearchUids:new Set(),
      batchTracks:[]
    };

    const LIBRARY_STORAGE_KEY = 'halo-music-library-v1';
    const PLAY_QUEUE_STORAGE_KEY = 'halo-music-play-queue-v1';
    const THEME_STORAGE_KEY = 'halo-music-theme';
    const ANNOUNCEMENT_STORAGE_KEY = 'halo-music-announcement-dismissed';
    const TOPLIST_TTL = 30 * 60 * 1000;
    const TOPLIST_CHARTS = [
      { key: 'hot', label: '热歌', enLabel: 'US Top 20' },
      { key: 'new', label: '新歌', enLabel: 'UK Top 20' },
      { key: 'rise', label: '飙升', enLabel: 'AU Top 20' },
    ];
    function uiLang(){ return window.HaloI18n?.lang === 'en' ? 'en' : 'zh'; }
    // 动态文案（下载进度、列表标记等）走这里，保证中英文都正确。
    function bilingual(zh,en){ return window.HaloI18n?.t ? window.HaloI18n.t(zh,en) : zh; }
    function chartLabel(chart){ return uiLang() === 'en' ? chart.enLabel : `${chart.label}榜`; }
    let toplistCache = {};
    let toplistLoading = {};
    let toplistFailed = {};
    let activeToplistChart = 'hot';
    const RECOMMEND_TTL = 5 * 60 * 1000;
    // 推荐歌手：站内既有的热门歌手池（头像为网易图床直链，加载失败回退首字母）。
    const POPULAR_ARTISTS = [
      { name: '周杰伦', avatar: '/avatars/zhou-jielun.jpg' },
      { name: '林俊杰', avatar: '/avatars/lin-junjie.jpg' },
      { name: '陈奕迅', avatar: '/avatars/eason-chan.jpg' },
      { name: '告五人', avatar: '/avatars/accusefive.jpg' },
      { name: '五月天', avatar: '/avatars/mayday.jpg' },
      { name: '邓紫棋', avatar: '/avatars/gem.jpg' },
      { name: '薛之谦', avatar: '/avatars/joker-xue.jpg' },
      { name: '孙燕姿', avatar: '/avatars/stefanie-sun.jpg' },
    ];
    // 英文界面的热门歌手（头像来自 Wikimedia，加载失败时回退首字母）。
    const POPULAR_ARTISTS_EN = [
      { name: 'Taylor Swift', avatar: '/avatars/taylor-swift.jpg' },
      { name: 'Ed Sheeran', avatar: '/avatars/ed-sheeran.jpg' },
      { name: 'The Weeknd', avatar: '/avatars/the-weeknd.jpg' },
      { name: 'Billie Eilish', avatar: '/avatars/billie-eilish.jpg' },
      { name: 'Bruno Mars', avatar: '/avatars/bruno-mars.jpg' },
      { name: 'Adele', avatar: '/avatars/adele.jpg' },
      { name: 'Coldplay', avatar: '/avatars/coldplay.jpg' },
      { name: 'Drake', avatar: '/avatars/drake.jpg' },
    ];
    function popularArtists(){
      return uiLang() === 'en' ? POPULAR_ARTISTS_EN : POPULAR_ARTISTS;
    }
    let recommendCache = { tracks: [], basis: '', at: 0 };
    let recommendLoading = false;
    let recommendFailed = false;
    const GUEST_AVATAR_ICON='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0 2c-4 0-7 2-7 4.5V21h14v-2.5c0-2.5-3-4.5-7-4.5Z" fill="currentColor"/></svg>';
    const SUN_ICON='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>';
    const MOON_ICON='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"/></svg>';

    const dom = {};
    let audioLevel = 0;
    const audioAnalyser = new AudioAnalyser();
    const playerFSM = new PlayerStateMachine(PlayerState.IDLE);
    let librarySaveChain = Promise.resolve();
    let createPlaylistForCurrentTrack = false;
    let pendingPlaylistTracks = [];
    let editingPlaylistId = null;
    let nextAudioPreload = null;
    let activePlaybackBlobUrl = '';
    let playbackRequestToken = 0;
    // 自动切歌重置音源时浏览器会补发 pause 事件；这期间不能把播放状态/媒体会话改成暂停。
    let playbackHandoff = false;
    // iOS 后台偶尔会以 NotAllowedError 拒绝自动起播，回到前台时补一次播放。
    let pendingResumeOnVisible = false;
    let searchRequestToken = 0;
    // 播放终态失败时自动切下一首；连续失败超过上限说明音源/网络整体不可用，停止切歌。
    let consecutivePlayFailures = 0;
    const MAX_CONSECUTIVE_PLAY_FAILURES = 3;
    // How many lyric lines to show either side of the active one on mobile.
    // One either side keeps each line tall enough to be a real tap target.
    const MOBILE_LYRIC_WINDOW = 2;

    async function fetchWithTimeout(input, options={}, timeoutMs=10000){
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),timeoutMs);
      const externalSignal=options.signal;
      const abort=()=>controller.abort();
      if(externalSignal){
        if(externalSignal.aborted)controller.abort();
        else externalSignal.addEventListener('abort',abort,{once:true});
      }
      try{return await fetch(input,{...options,signal:controller.signal});}
      finally{
        clearTimeout(timer);
        externalSignal?.removeEventListener('abort',abort);
      }
    }
    let nextTrackPrepareToken = 0;
    let preparedNextTrack = null;
    let workspaceRemovedTabs = [];
    let workspaceRemovedPlaylistControls = [];
    let workspaceDesktopPlaylistId = null;
    let pendingAndroidUpdateUrl = '';
    let pendingAndroidUpdateVersion = '';

    function $(id){return document.getElementById(id);}
    function t(k){return translations.zh[k]||k;}
    let toastTimer = null;
    function showToast(msg,duration=2000){
      const toast=$('toast'); if(!toast)return;
      toast.textContent=msg;
      toast.classList.add('show');
      if(toastTimer)clearTimeout(toastTimer);
      toastTimer=setTimeout(()=>{toast.classList.remove('show');toastTimer=null;},duration);
    }
    function updateDesktopPlaybackVisual(){
      dom.playerPanel?.classList.toggle('is-playing',Boolean(state.isPlaying));
    }
    function isCurrentPlaying(track){
      return Boolean(track&&state.currentTrack&&state.currentTrack.uid===track.uid&&state.isPlaying);
    }
    // 所有列表里的播放图标（▶/⏸）统一跟随当前播放状态。
    function normalizeMatchText(value){
      return String(value||'').toLowerCase().replace(/\s+/g,'').trim();
    }
    function rowMatchesCurrent(rowUid,title,artist){
      if(!state.currentTrack)return false;
      if(rowUid&&rowUid===state.currentTrack.uid)return true;
      return normalizeMatchText(title)===normalizeMatchText(state.currentTrack.title)
        &&normalizeMatchText(artist)===normalizeMatchText(state.currentTrack.artist);
    }
    function updatePlayMarks(){
      const uid=state.currentTrack?.uid||'';
      const playing=Boolean(state.isPlaying);
      document.querySelectorAll('[data-track-uid]').forEach(row=>{
        const same=row.dataset.trackUid===uid
          ||(row.dataset.trackTitle&&normalizeMatchText(row.dataset.trackTitle)===normalizeMatchText(state.currentTrack?.title)
            &&normalizeMatchText(row.dataset.trackArtist)===normalizeMatchText(state.currentTrack?.artist));
        row.classList.toggle('playing',same);
        const glyph=playIcon(same&&playing);
        row.querySelectorAll('.discovery-play-mark, .mini-cover-play, [data-play-toggle]').forEach(mark=>{
          mark.innerHTML=glyph;
        });
      });
      updatePlayerBar();
    }
    function updateAuthUI(){
      const authenticated=state.isAuthenticated;
      document.body.classList.toggle('is-guest',!authenticated);
      if(dom.accountNavLabel)dom.accountNavLabel.textContent=authenticated?(state.profileName||'我的账号'):'登录 / 注册';
      if(dom.accountNavAvatar){
        if(authenticated)dom.accountNavAvatar.textContent=(state.profileName||'H').slice(0,1).toUpperCase();
        else dom.accountNavAvatar.innerHTML=GUEST_AVATAR_ICON;
      }
      if(dom.accountNavButton){
        dom.accountNavButton.classList.toggle('is-authenticated',authenticated);
        dom.accountNavButton.setAttribute('aria-label',authenticated?`我的账号：${state.profileName}`:'登录账号');
        dom.accountNavButton.title=authenticated?'打开我的':'登录 / 注册';
      }
    }
    function setAuthGate(authenticated){
      state.isAuthenticated=Boolean(authenticated);
      updateAuthUI();
    }
    const AUTH_ERROR_MESSAGES={
      google_not_configured:'Google 登录尚未配置，请联系管理员',
      google_database:'账号数据库暂不可用',
      google_cancelled:'已取消 Google 登录',
      google_state:'登录会话已过期，请重试',
      google_token:'Google 授权失败，请重试',
      google_profile:'无法读取 Google 资料，请重试',
      google_email:'Google 账号邮箱未验证，无法登录',
      google_conflict:'该邮箱已绑定其他 Google 账号',
      google_failed:'Google 登录失败，请稍后重试'
    };
    let authMode='login';
    let registerCodeTimer=null;

    function authMessage(value){
      return AUTH_ERROR_MESSAGES[value]||'登录失败，请稍后重试';
    }
    function setAuthError(element,message){
      if(!element)return;
      element.textContent=message||'';
      element.hidden=!message;
    }
    function setAuthMode(mode='login'){
      authMode=mode==='register'?'register':'login';
      const registering=authMode==='register';
      dom.loginForm.hidden=registering;
      dom.registerForm.hidden=!registering;
      dom.authTabLogin.classList.toggle('is-active',!registering);
      dom.authTabRegister.classList.toggle('is-active',registering);
      dom.authTabLogin.setAttribute('aria-selected',String(!registering));
      dom.authTabRegister.setAttribute('aria-selected',String(registering));
      dom.loginTitle.textContent=registering?'创建 HALO MUSIC 账号':'登录 HALO MUSIC';
      dom.loginDescription.textContent=registering?'邮箱验证码注册，或直接使用 Google 账号':'登录后可同步收藏与歌单；搜索和播放无需登录';
      dom.googleAuthLabel.textContent=registering?'使用 Google 账号注册':'使用 Google 账号继续';
      dom.loginSubmit.textContent='登录';
      dom.loginPasswordInput.autocomplete='current-password';
      setAuthError(dom.loginError,'');
      setAuthError(dom.registerError,'');
      setTimeout(()=>(registering?dom.registerEmailInput:dom.loginAccountInput).focus(),40);
    }
    function handleAuthRedirect(){
      let url;
      try{url=new URL(window.location.href);}catch(e){return;}
      const provider=url.searchParams.get('auth');
      const error=url.searchParams.get('auth_error');
      if(!provider&&!error)return;
      url.searchParams.delete('auth');
      url.searchParams.delete('auth_error');
      const query=url.searchParams.toString();
      try{history.replaceState(null,'',url.pathname+(query?`?${query}`:'')+url.hash);}catch(e){}
      if(error){showToast(authMessage(error));return;}
      if(provider==='google'&&state.isAuthenticated)showToast('已使用 Google 账号登录');
    }
    // 离线时用上次登录的账号恢复本地收藏/歌单，保证已下载的歌能找到播放入口。
    const LAST_USER_KEY='halo-music-last-user';
    function cachedAccountName(){
      try{return localStorage.getItem(LAST_USER_KEY)||'';}catch(error){return '';}
    }
    function rememberAccountName(username){
      try{
        if(username)localStorage.setItem(LAST_USER_KEY,username);
        else localStorage.removeItem(LAST_USER_KEY);
      }catch(error){}
    }
    async function loadAuthSession(){
      let authenticated=false;
      try{
        const response=await fetch('/api/me',{credentials:'same-origin'});
        if(response.ok){
          const data=await response.json();
          if(data&&data.username){
            authenticated=true;
            state.profileName=data.username;
            rememberAccountName(data.username);
            setAuthGate(true);
            await loadLibraryForAuthenticatedUser();
            loadPlayQueueFromStorage(getPlayQueueStorageKey(data.username));
          }
        }
      }catch(e){
        const offlineUser=cachedAccountName();
        if(offlineUser){
          authenticated=true;
          state.profileName=offlineUser;
          setAuthGate(true);
          if(loadLibraryFromStorage(getLibraryStorageKey(offlineUser))){
            renderPlaylistOptions();
            renderPlaylistList();
            updateMainFavButton();
          }
          loadPlayQueueFromStorage(getPlayQueueStorageKey(offlineUser));
        }
      }
      finally{
        setAuthGate(authenticated);
        updateAuthUI();
        if(!authenticated && !state.currentTrack && window.matchMedia('(min-width: 761px)').matches){
          setDesktopView('search');
        }
        handleAuthRedirect();
      }
    }
    function openLoginModal(mode='login'){
      setAuthMode(mode);
      dom.loginModal.classList.add('show');
      dom.loginModal.setAttribute('aria-hidden','false');
      setTimeout(()=>(mode==='register'?dom.registerEmailInput:dom.loginAccountInput).focus(),40);
    }
    function closeLoginModal(){
      dom.loginModal.classList.remove('show');
      dom.loginModal.setAttribute('aria-hidden','true');
      dom.loginPasswordInput.value='';
      dom.registerPasswordInput.value='';
    }
    function requirePlayback(){
      return true;
    }
    function requireLibraryAccess(){
      if(state.isAuthenticated)return true;
      showToast(bilingual('未登录，无法进行该操作','Log in to use this feature'));
      openLoginModal();
      return false;
    }
    async function completeAuth(username,successMessage='登录成功，收藏与歌单已同步'){
      setAuthGate(true);
      state.profileName=username||state.profileName;
      closeLoginModal();
      updateAuthUI();
      await loadLibraryForAuthenticatedUser();
      loadPlayQueueFromStorage(getPlayQueueStorageKey(state.profileName));
      renderPlaylistList();
      showToast(successMessage);
    }
    async function submitLogin(){
      const username=dom.loginAccountInput.value.trim();
      const password=dom.loginPasswordInput.value;
      if(!username||!password){setAuthError(dom.loginError,'请输入用户名和密码');return;}
      setAuthError(dom.loginError,'');
      dom.loginSubmit.disabled=true;
      dom.loginSubmit.textContent='登录中…';
      try{
        const response=await fetch('/api/login',{
          method:'POST',
          credentials:'same-origin',
          headers:{'Content-Type':'application/json'},
          body:JSON.stringify({username,password})
        });
        const data=await response.json().catch(()=>({}));
        if(!response.ok){setAuthError(dom.loginError,data.error||'请求失败，请稍后重试');return;}
        await completeAuth(data.username||username);
      }catch(e){
        setAuthError(dom.loginError,'网络错误，无法连接登录服务');
      }finally{
        dom.loginSubmit.disabled=false;
        dom.loginSubmit.textContent='登录';
      }
    }
    async function sendRegisterCode(){
      const email=dom.registerEmailInput.value.trim();
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)){
        setAuthError(dom.registerError,'请输入有效的邮箱地址');
        return;
      }
      setAuthError(dom.registerError,'');
      dom.registerSendCode.disabled=true;
      let remaining=60;
      const renderCountdown=()=>{
        if(remaining<=0){
          dom.registerSendCode.textContent='重新发送';
          dom.registerSendCode.disabled=false;
          if(registerCodeTimer){clearInterval(registerCodeTimer);registerCodeTimer=null;}
          return;
        }
        dom.registerSendCode.textContent=`${remaining}s 后重发`;
        remaining-=1;
      };
      try{
        const response=await fetch('/api/email-code',{
          method:'POST',
          credentials:'same-origin',
          headers:{'Content-Type':'application/json'},
          body:JSON.stringify({email})
        });
        const data=await response.json().catch(()=>({}));
        if(!response.ok){
          setAuthError(dom.registerError,data.error||'验证码发送失败，请稍后重试');
          dom.registerSendCode.disabled=false;
          dom.registerSendCode.textContent='发送验证码';
          return;
        }
        showToast('验证码已发送，请检查邮箱');
        remaining=Number(data.cooldown||60);
        renderCountdown();
        registerCodeTimer=setInterval(renderCountdown,1000);
      }catch(e){
        setAuthError(dom.registerError,'网络错误，无法发送验证码');
        dom.registerSendCode.disabled=false;
        dom.registerSendCode.textContent='发送验证码';
      }
    }
    async function submitRegister(){
      const email=dom.registerEmailInput.value.trim();
      const code=dom.registerCodeInput.value.trim();
      const username=dom.registerUsernameInput.value.trim();
      const password=dom.registerPasswordInput.value;
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)){setAuthError(dom.registerError,'请输入有效的邮箱地址');return;}
      if(!/^\d{6}$/.test(code)){setAuthError(dom.registerError,'请输入 6 位邮箱验证码');return;}
      if(username.length<3||username.length>20){setAuthError(dom.registerError,'用户名需为 3–20 位');return;}
      if(password.length<8){setAuthError(dom.registerError,'密码至少需要 8 位');return;}
      setAuthError(dom.registerError,'');
      dom.registerSubmit.disabled=true;
      dom.registerSubmit.textContent='创建中…';
      try{
        const response=await fetch('/api/register',{
          method:'POST',
          credentials:'same-origin',
          headers:{'Content-Type':'application/json'},
          body:JSON.stringify({email,code,username,password})
        });
        const data=await response.json().catch(()=>({}));
        if(!response.ok){setAuthError(dom.registerError,data.error||'注册失败，请稍后重试');return;}
        await completeAuth(data.username||username,'账号创建成功，已自动登录');
      }catch(e){
        setAuthError(dom.registerError,'网络错误，无法连接注册服务');
      }finally{
        dom.registerSubmit.disabled=false;
        dom.registerSubmit.textContent='创建账号';
      }
    }
    function startGoogleAuth(){
      window.location.assign('/api/auth/google/start');
    }
    async function toggleAuth(){
      if(!state.isAuthenticated){openLoginModal();return;}
      await librarySaveChain;
      const previousUsername=state.profileName;
      try{await fetch('/api/logout',{method:'POST',credentials:'same-origin'});}catch(e){}
      try{
        if(previousUsername){
          localStorage.removeItem(getLibraryStorageKey(previousUsername));
          localStorage.removeItem(getPlayQueueStorageKey(previousUsername));
        }
        rememberAccountName('');
      }catch(e){}
      dom.audio.pause();
      state.isAuthenticated=false;
      state.profileName='';
      state.favorites=[];
      state.playlists=[];
      state.playQueue=[];
      state.currentTrack=null;
      document.body.classList.remove('has-track');
      state.playContext={type:'results',index:-1,playlistId:null};
      closeAccountProfile();
      renderPlaylistOptions();
      renderPlaylistList();
      updateMainFavButton();
      setAuthGate(false);
      showToast('已退出登录，收藏和歌单已隐藏');
    }
    function applyTheme(theme){
      const next=theme==='light'?'light':'dark';
      document.documentElement.dataset.theme=next;
      dom.themeIcon.innerHTML=next==='light'?MOON_ICON:SUN_ICON;
      dom.themeToggle.title=next==='light'?'切换暗色模式':'切换亮色模式';
      // Keep the mobile browser chrome in step with the app background.
      const meta=document.querySelector('meta[name="theme-color"]');
      if(meta) meta.setAttribute('content',next==='light'?'#f7f7f2':'#18201c');
      try{localStorage.setItem(THEME_STORAGE_KEY,next);}catch(e){}
    }
    function toggleTheme(){
      applyTheme(document.documentElement.dataset.theme==='light'?'dark':'light');
    }
    function formatTime(sec){
      if(!isFinite(sec)||sec<0)sec=0;
      const m=Math.floor(sec/60);const s=Math.floor(sec%60);
      return String(m).padStart(2,'0')+':'+String(s).padStart(2,'0');
    }

    // 搜索词相关度：搜索词通常是「歌名 + 歌手」，两边分别命中才算相关，
    // 避免翻唱/加速版/伴奏因为标题里带关键词而排到原唱前面。
    const TITLE_NOISE_RE=/\b(cover|remix|sped up|slowed|instrumental|karaoke|tribute|live)\b|翻唱|伴奏|现场|加速|降速|钢琴版|吉他版/i;
    function searchRelevance(track){
      const query=normalizeMusicMatchText(state.searchKeyword);
      if(!query)return 0;
      const title=normalizeMusicMatchText(track?.title);
      const artist=normalizeMusicMatchText(track?.artist);
      let score=0;
      if(title&&query===title)score+=140;
      else if(title.length>=2&&query.includes(title))score+=80;
      else if(title&&title.includes(query))score+=30;
      if(artist&&query===artist)score+=100;
      else if(artist.length>=2&&query.includes(artist))score+=90;
      else if(artist&&artist.includes(query))score+=40;
      if(track?.title&&TITLE_NOISE_RE.test(track.title))score-=70;
      return score;
    }

    function getInterleavedSearchList(){
      const grouped={netease:[],qq:[],kuwo:[],migu:[]};
      state.searchResults.forEach((t,order)=>{
        if(grouped[t.source]){t._order=order;grouped[t.source].push(t);}
      });
      Object.keys(grouped).forEach(k=>grouped[k].sort((a,b)=>(a.displayIndex||0)-(b.displayIndex||0)));
      const order=['netease','kuwo','migu','qq'];
      const idx={netease:0,qq:0,kuwo:0,migu:0};
      const out=[];
      let added=true;
      while(added){
        added=false;
        for(const s of order){
          const arr=grouped[s]; const i=idx[s];
          if(arr && i<arr.length){out.push(arr[i]);idx[s]++;added=true;}
        }
      }
      if(state.searchKeyword){
        out.sort((a,b)=>{
          const relevance=searchRelevance(b)-searchRelevance(a);
          if(relevance)return relevance;
          const priority=sourcePriority(b.source)-sourcePriority(a.source);
          if(priority)return priority;
          return (a._order||0)-(b._order||0);
        });
      }
      return out;
    }

    // 界面只提供中文，文案在启动时统一注入一次即可。
    function applyStaticText(){
      document.querySelectorAll('[data-i18n]').forEach(el=>{
        const key=el.dataset.i18n;
        if(key) el.textContent = t(key);
      });
      document.querySelectorAll('[data-i18n-title]').forEach(el=>{
        const key=el.dataset.i18nTitle;
        if(key){el.title=t(key);el.setAttribute('aria-label',t(key));}
      });
      dom.searchInput.placeholder = '输入歌名 / 歌手，回车搜索…';
      dom.playlistNameInput.placeholder = '例如：通勤歌单 / 宝可梦歌单';
      renderPlaylistOptions();
      updatePlaylistInfoLabel();
    }

    // 音质标签只展示上游明确标注的结果；无法确认时不显示，避免误导性宣传。

    // ===================== 歌单缓存 / 导出 =====================

    function serializeTrack(track){
      if(!track) return null;
      const keys=[
        'uid','source','displayIndex','keyword','songid','songMid','qqId','qqSearchKey','qqIndex','jooxIndex',
        'apicxSearchKey','apicxIndex',
        'title','artist','album','cover','pageUrl','duration','mediaMid',
        'quality','qualityLabel','qqQualityText','pay'
      ];
      const out={};
      keys.forEach(k=>{
        if(track[k]!==undefined && track[k]!==null && track[k]!=='') out[k]=track[k];
      });
      out.detailsLoaded=false;
      out.audioUrl=null;
      out.lrc=null;
      out.lrcUrl=null;
      return out.uid ? out : null;
    }

    function deserializeTrack(raw){
      const track=serializeTrack(raw);
      if(!track) return null;
      track.detailsLoaded=false;
      track.audioUrl=null;
      track.lrc=null;
      track.lrcUrl=null;
      return track;
    }

    function getLibrarySnapshot(){
      return {
        version:1,
        savedAt:new Date().toISOString(),
        favorites:state.favorites.map(serializeTrack).filter(Boolean),
        playlists:state.playlists.map(pl=>({
          id:pl.id,
          name:pl.name,
          ...(pl.desc?{desc:String(pl.desc).slice(0,200)}:{}),
          tracks:(pl.tracks||[]).map(serializeTrack).filter(Boolean)
        }))
      };
    }

    function getLibraryStorageKey(username=state.isAuthenticated ? state.profileName : ''){
      return `${LIBRARY_STORAGE_KEY}:${username ? `user:${username}` : 'guest'}`;
    }

    function getPlayQueueStorageKey(username=state.isAuthenticated ? state.profileName : ''){
      return `${PLAY_QUEUE_STORAGE_KEY}:${username ? `user:${username}` : 'guest'}`;
    }

    function savePlayQueueToStorage(){
      try{
        localStorage.setItem(getPlayQueueStorageKey(),JSON.stringify({
          version:1,
          tracks:state.playQueue.map(serializeTrack).filter(Boolean)
        }));
      }catch(error){
        console.warn('save play queue failed',error);
      }
    }

    function loadPlayQueueFromStorage(key=getPlayQueueStorageKey()){
      try{
        const raw=localStorage.getItem(key);
        const data=raw?JSON.parse(raw):null;
        state.playQueue=Array.isArray(data?.tracks)
          ? data.tracks.map(deserializeTrack).filter(Boolean)
          : [];
        state.playQueue.forEach(track=>{
          if(track?.uid&&!state.trackMap.has(track.uid))state.trackMap.set(track.uid,track);
        });
      }catch(error){
        state.playQueue=[];
        console.warn('load play queue failed',error);
      }
    }

    function writeLibraryToStorage(snapshot, key=getLibraryStorageKey()){
      try{
        localStorage.setItem(key, JSON.stringify(snapshot));
      }catch(e){
        console.warn('save library failed', e);
      }
    }

    function queueLibraryDatabaseSave(snapshot){
      const username=state.profileName;
      if(!state.isAuthenticated || !username)return;
      librarySaveChain=librarySaveChain.then(async()=>{
        if(!state.isAuthenticated || state.profileName!==username)return;
        const response=await fetch('/api/library',{
          method:'PUT',
          credentials:'same-origin',
          headers:{'Content-Type':'application/json'},
          body:JSON.stringify(snapshot)
        });
        if(!response.ok){
          const data=await response.json().catch(()=>({}));
          throw new Error(data.error||`library sync failed (${response.status})`);
        }
      }).catch(error=>console.warn('sync library failed', error));
    }

    function saveLibraryToStorage(){
      const snapshot=getLibrarySnapshot();
      writeLibraryToStorage(snapshot);
      queueLibraryDatabaseSave(snapshot);
    }

    function rebuildLibraryTrackMap(){
      [...state.favorites, ...state.playlists.flatMap(pl=>pl.tracks||[])].forEach(track=>{
        if(track && track.uid && !state.trackMap.has(track.uid)){
          state.trackMap.set(track.uid, track);
        }
      });
    }

    function applyLibrarySnapshot(data){
      if(!data || typeof data!=='object')return false;
      state.favorites=Array.isArray(data.favorites)
        ? data.favorites.map(deserializeTrack).filter(Boolean)
        : [];
      state.playlists=Array.isArray(data.playlists)
        ? data.playlists.map((pl,idx)=>({
            id:pl.id || ('pl-cached-'+idx+'-'+Date.now()),
            name:pl.name || '未命名歌单',
            desc:typeof pl.desc==='string'?pl.desc.slice(0,200):'',
            tracks:Array.isArray(pl.tracks) ? pl.tracks.map(deserializeTrack).filter(Boolean) : []
          }))
        : [];
      rebuildLibraryTrackMap();
      return true;
    }

    function readLibrarySnapshotFromStorage(key){
      try{
        const raw=localStorage.getItem(key);
        return raw ? JSON.parse(raw) : null;
      }catch(e){
        console.warn('load library failed', e);
        return null;
      }
    }

    function loadLibraryFromStorage(key=getLibraryStorageKey()){
      const snapshot=readLibrarySnapshotFromStorage(key);
      return snapshot ? applyLibrarySnapshot(snapshot) : false;
    }

    async function loadLibraryForAuthenticatedUser(){
      if(!state.isAuthenticated || !state.profileName)return;
      const username=state.profileName;
      const fallbackSnapshot=getLibrarySnapshot();
      const userKey=getLibraryStorageKey(username);
      const hasAccountCache=loadLibraryFromStorage(userKey);
      const legacySnapshot=hasAccountCache ? null : readLibrarySnapshotFromStorage(LIBRARY_STORAGE_KEY);

      try{
        const response=await fetch('/api/library',{credentials:'same-origin'});
        if(!response.ok)throw new Error(`library load failed (${response.status})`);
        const data=await response.json();
        if(!state.isAuthenticated || state.profileName!==username)return;
        if(data.library){
          applyLibrarySnapshot(data.library);
          writeLibraryToStorage(getLibrarySnapshot(),userKey);
        }else{
          if(!hasAccountCache)applyLibrarySnapshot(legacySnapshot||fallbackSnapshot);
          const snapshot=getLibrarySnapshot();
          writeLibraryToStorage(snapshot,userKey);
          queueLibraryDatabaseSave(snapshot);
        }
      }catch(error){
        console.warn('load cloud library failed', error);
        if(!hasAccountCache)applyLibrarySnapshot(legacySnapshot||fallbackSnapshot);
      }

      renderPlaylistOptions();
      renderPlaylistList();
      updateMainFavButton();
    }

    function exportPlaylistData(){
      const payload=getLibrarySnapshot();
      const hasAny=payload.favorites.length || payload.playlists.length;
      if(!hasAny){showToast(t('toastPlaylistExportEmpty'));return;}

      const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json;charset=utf-8'});
      const url=URL.createObjectURL(blob);
      const a=document.createElement('a');
      const date=new Date().toISOString().slice(0,10);
      a.href=url;
      a.download='halo-music-playlists-'+date+'.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(t('toastPlaylistExported'));
    }

    function importText(...values){
      for(const value of values){
        if(value===undefined||value===null)continue;
        if(typeof value==='object')continue;
        const text=String(value).trim();
        if(text)return text;
      }
      return '';
    }

    function importArtist(raw){
      const value=raw?.ar||raw?.artists||raw?.singer||raw?.singers||raw?.artist||raw?.artistName
        ||raw?.singer_name||raw?.singerName||raw?.singername||raw?.['歌手']||raw?.['歌手名'];
      if(Array.isArray(value))return value.map(item=>importText(item?.name,item?.title,item?.singer_name,item?.['歌手'],item)).filter(Boolean).join(' / ');
      if(value&&typeof value==='object')return importText(value.name,value.title,value.singer_name,value['歌手']);
      return importText(value);
    }

    function importTrackId(raw, source){
      const ids={
        netease:[raw.id,raw.songid,raw.songId,raw.song_id,raw.songID,raw.trackId],
        qq:[raw.songmid,raw.songMid,raw.song_mid,raw.mid,raw?.file?.media_mid,raw.id,raw.songid,raw.songId]
      };
      const id=importText(...(ids[source]||[]));
      return id;
    }

    function normalizeImportCover(raw, source){
      const cover=importText(
        raw?.al?.picUrl,raw?.al?.pic_str,raw?.album?.picUrl,raw?.album?.cover,raw?.album?.pic,
        raw.pic,raw.picUrl,raw.cover,raw.albumPic,raw.album_pic,raw.albumUrl,raw['专辑图片']
      );
      if(cover)return cover;
      const albumMid=importText(raw?.album?.mid,raw.albummid,raw.albumMid);
      return source==='qq'&&albumMid ? `https://y.gtimg.cn/music/photo_new/T002R300x300M000${albumMid}.jpg` : '';
    }

    function normalizeProviderTrack(raw, source, index){
      if(!raw||typeof raw!=='object')return null;
      if(source!=='netease'&&source!=='qq')return null;
      const id=importTrackId(raw,source);
      const title=importText(raw.name,raw.songname,raw.songName,raw.song_name,raw.title,raw.musicName,raw.trackName,raw['歌曲名称'],raw['歌名']);
      if(!title)return null;
      const artist=importArtist(raw)||importText(raw.artist_name,raw.artistName,raw['艺术家'],'Unknown');
      const album=importText(raw?.al?.name,raw?.album?.name,raw.albumname,raw.albumName,raw.album_name,raw.album,raw['专辑']);
      const cover=normalizeImportCover(raw,source);
      const safeId=id||`${title}-${artist}-${index}`;
      const track={
        uid:`${source}-${safeId}`,
        source,
        songid:safeId,
        title,
        artist,
        album,
        cover,
        keyword:`${title} ${artist}`.trim(),
        detailsLoaded:false,
        audioUrl:null,
        lrc:null,
        lrcUrl:null
      };
      if(source==='qq'){
        track.qqId=safeId;
        track.songMid=safeId;
        track.qqSearchKey=track.keyword;
      }
      return track;
    }

    function normalizeExternalPlaylist(data){
      if(!data||typeof data!=='object')return null;
      if(Array.isArray(data.favorites)||Array.isArray(data.playlists))return data;

      const result={favorites:[],playlists:[]};
      const addPlaylist=(source,raw,name,tracks)=>{
        if(!Array.isArray(tracks))return false;
        const normalized=tracks.map((track,index)=>normalizeProviderTrack(track,source,index)).filter(Boolean);
        if(!normalized.length)return false;
        result.playlists.push({
          id:`import-${source}-${importText(raw?.id,raw?.dissid,raw?.rid,raw?.playlistId,raw?.playlist_id,name,Date.now())}-${result.playlists.length}`,
          name:importText(name,raw?.name,raw?.title,raw?.dissname,raw?.playlistName,raw?.listName,'导入歌单'),
          tracks:normalized
        });
        return true;
      };
      const firstArray=(...values)=>values.find(Array.isArray);
      const qqPayload=data?.req_0?.data||data?.req_1?.data||data?.data||data;

      // NetEase Cloud Music: playlist detail responses use playlist.tracks and each track has ar/al.
      const neteasePlaylist=data.playlist&&Array.isArray(data.playlist.tracks)&&data.playlist.tracks.some(track=>track?.ar||track?.al)
        ? data.playlist : null;
      if(neteasePlaylist){
        addPlaylist('netease',neteasePlaylist,neteasePlaylist.name,neteasePlaylist.tracks);
      }else if(Array.isArray(data.tracks)&&data.tracks.some(track=>track?.ar||track?.al)){
        addPlaylist('netease',data,data.name||data.title,data.tracks);
      }

      // QQ Music's playlist detail APIs use cdlist[].songlist, including the req_0.data wrapper.
      const qqLists=firstArray(data.cdlist,data?.data?.cdlist,data?.req_0?.data?.cdlist,data?.req_1?.data?.cdlist);
      let hasQQPlaylist=false;
      if(qqLists){
        qqLists.forEach(list=>{
          hasQQPlaylist=addPlaylist('qq',list,list.dissname||list.name||list.title,list.songlist||list.songList||list.tracks)||hasQQPlaylist;
        });
      }else{
        const qqTracks=firstArray(qqPayload.songlist,qqPayload.songList);
        if(qqTracks)hasQQPlaylist=addPlaylist('qq',qqPayload,qqPayload.dissname||qqPayload.name||qqPayload.title,qqTracks);
      }

      return result.playlists.length?result:null;
    }

    function mergeImportedTracks(targetList, rawTracks){
      let added=0;
      if(!Array.isArray(rawTracks)) return added;

      rawTracks.forEach(raw=>{
        const imported=deserializeTrack(raw);
        if(!imported || !imported.uid) return;

        const track=state.trackMap.get(imported.uid) || imported;
        if(!state.trackMap.has(track.uid)) state.trackMap.set(track.uid, track);

        if(!targetList.some(item=>item.uid===track.uid)){
          targetList.push(track);
          added++;
        }
      });

      return added;
    }

    function importPlaylistData(data){
      if(!data || typeof data!=='object') throw new Error('invalid import data');
      const normalized=normalizeExternalPlaylist(data);
      if(!normalized) return {empty:true, addedFavorites:0, addedPlaylists:0, addedPlaylistTracks:0, totalAdded:0};
      data=normalized;

      let addedFavorites=0;
      let addedPlaylists=0;
      let addedPlaylistTracks=0;

      addedFavorites=mergeImportedTracks(state.favorites, data.favorites);

      const importedPlaylists=Array.isArray(data.playlists) ? data.playlists : [];
      importedPlaylists.forEach((pl,idx)=>{
        if(!pl || typeof pl!=='object') return;

        const fallbackName='导入歌单';
        const name=(pl.name || fallbackName).toString().trim() || fallbackName;
        const rawId=(pl.id || '').toString().trim();

        let target=rawId ? state.playlists.find(item=>item.id===rawId) : null;
        if(!target) target=state.playlists.find(item=>item.name===name);

        if(!target){
          let id=rawId || ('pl-import-'+Date.now()+'-'+idx+'-'+Math.random().toString(16).slice(2));
          if(state.playlists.some(item=>item.id===id)){
            id='pl-import-'+Date.now()+'-'+idx+'-'+Math.random().toString(16).slice(2);
          }
          target={id,name,tracks:[]};
          state.playlists.push(target);
          addedPlaylists++;
        }

        addedPlaylistTracks += mergeImportedTracks(target.tracks, pl.tracks);
      });

      const totalAdded=addedFavorites + addedPlaylists + addedPlaylistTracks;
      const hasUsableData=(Array.isArray(data.favorites) && data.favorites.length) || importedPlaylists.length;
      if(!hasUsableData) return {empty:true, addedFavorites, addedPlaylists, addedPlaylistTracks, totalAdded};

      rebuildLibraryTrackMap();
      renderPlaylistOptions();
      saveLibraryToStorage();
      renderPlaylistList();
      updateMainFavButton();

      return {empty:false, addedFavorites, addedPlaylists, addedPlaylistTracks, totalAdded};
    }

    function playlistImportSuccessMessage(stat,meta={}){
      const base=`${t('toastPlaylistImported')}：新增 ${stat.addedPlaylists} 个歌单，${stat.addedFavorites} 首收藏，${stat.addedPlaylistTracks} 首歌单歌曲。`;
      if(!meta.truncated)return base;
      const skipped=Math.max(0,Number(meta.total||0)-Number(meta.imported||0));
      return `${base} 原歌单共 ${meta.total} 首，受平台单次导入限制只导入了前 ${meta.imported} 首，跳过 ${skipped} 首。`;
    }

    function openImportPlaylistModal(){
      if(!requireLibraryAccess())return;
      dom.importPlaylistModal.classList.add('show');
      dom.importPlaylistModal.setAttribute('aria-hidden','false');
      dom.importPlaylistUrl.value='';
      dom.importPlaylistNote.textContent=t('importPlaylistNote');
      if(window.matchMedia('(min-width:761px) and (hover:hover)').matches){
        setTimeout(()=>dom.importPlaylistUrl.focus(),40);
      }
    }

    function closeImportPlaylistModal(){
      if(dom.importPlaylistConfirm.disabled)return;
      dom.importPlaylistModal.classList.remove('show');
      dom.importPlaylistModal.setAttribute('aria-hidden','true');
    }

    function setImportPlaylistLoading(loading){
      dom.importPlaylistConfirm.disabled=loading;
      dom.importPlaylistFileBtn.disabled=loading;
      dom.importPlaylistCancel.disabled=loading;
      dom.importPlaylistModal.classList.toggle('is-loading',loading);
      dom.importPlaylistConfirm.textContent=loading?t('importPlaylistLoading'):t('importPlaylistConfirm');
      dom.importPlaylistNote.textContent=loading?t('importPlaylistLoading'):t('importPlaylistNote');
    }

    function releaseImportPlaylistFocus(){
      if(document.activeElement===dom.importPlaylistUrl)dom.importPlaylistUrl.blur();
    }

    async function importPlaylistFromLink(){
      if(!requireLibraryAccess())return;
      const url=dom.importPlaylistUrl.value.trim();
      if(!url){showToast('请粘贴歌单分享链接。');return;}
      releaseImportPlaylistFocus();
      setImportPlaylistLoading(true);
      try{
        const response=await fetch('/api/import-playlist',{
          method:'POST',
          credentials:'same-origin',
          headers:{'Content-Type':'application/json'},
          body:JSON.stringify({url})
        });
        const data=await response.json().catch(()=>({}));
        if(!response.ok)throw new Error(data.error||`playlist import failed (${response.status})`);
        const stat=importPlaylistData(data);
        if(stat.empty){showToast(t('toastPlaylistImportEmpty'));return;}
        const imported=data.playlists?.[0]?.tracks?.length||stat.addedPlaylistTracks;
        showToast(playlistImportSuccessMessage(stat,{truncated:data.truncated,total:data.total,imported}),5000);
        dom.importPlaylistUrl.value='';
        dom.importPlaylistModal.classList.remove('show');
        dom.importPlaylistModal.setAttribute('aria-hidden','true');
      }catch(error){
        console.error('import playlist link failed',error);
        showToast(error.message||t('toastPlaylistImportError'));
      }finally{
        setImportPlaylistLoading(false);
      }
    }

    function handleImportPlaylistFile(e){
      if(!requireLibraryAccess()){e.target.value='';return;}
      const input=e.target;
      const file=input.files && input.files[0];
      if(!file) return;

      const reader=new FileReader();
      reader.onload=()=>{
        try{
          const data=JSON.parse(reader.result);
          const stat=importPlaylistData(data);
          if(stat.empty){
            showToast(t('toastPlaylistImportEmpty'));
          }else{
            showToast(playlistImportSuccessMessage(stat),5000);
            dom.importPlaylistModal.classList.remove('show');
            dom.importPlaylistModal.setAttribute('aria-hidden','true');
          }
        }catch(err){
          console.error('import playlist failed', err);
          showToast(t('toastPlaylistImportError'));
        }finally{
          input.value='';
        }
      };
      reader.onerror=()=>{
        showToast(t('toastPlaylistImportError'));
        input.value='';
      };
      reader.readAsText(file, 'utf-8');
    }

    function renderPlaylistOptions(){
      if(!state.playlists.length){
        state.playContext.playlistId=null;
        return;
      }
      const prev=state.playContext.playlistId;
      const nextValue=state.playlists.some(pl=>pl.id===prev) ? prev : state.playlists[0].id;
      state.playContext.playlistId=nextValue;
    }

    function getSelectedPlaylistId(){
      return state.mobilePlaylistDetailId || state.playContext.playlistId || state.playlists[0]?.id || '';
    }

    // ===================== 各平台搜索 =====================

    // 音源优先级：同一个「歌名+歌手」命中多源时，保留更可能给完整版的来源。
    function sourcePriority(source){
      if(source==='kuwo')return 4;
      if(source==='migu')return 3;
      if(source==='netease')return 2;
      if(source==='qq')return 1;
      return 0;
    }
    function artistMatchKey(value){
      return String(value||'')
        .split(/[/、,&，]|\bfeat\.?\b|\bft\.?\b/i)
        .map(part=>normalizeMusicMatchText(part))
        .filter(Boolean)
        .sort()
        .join('+');
    }
    function artistNameCount(value){
      return String(value||'')
        .split(/[/、,&，]|\bfeat\.?\b|\bft\.?\b/i)
        .map(part=>part.trim())
        .filter(Boolean).length;
    }
    // 多人拼盘的署名（3 人及以上）多半是合辑/现场串烧，不作为单曲结果展示。
    function isNoisySearchTrack(track){
      return artistNameCount(track?.artist)>=3;
    }
    function isDuplicateSearchTrack(track){
      const title=normalizeMusicMatchText(track?.title);
      if(!title)return false;
      const artistKey=artistMatchKey(track?.artist);
      const index=state.searchResults.findIndex(existing=>
        normalizeMusicMatchText(existing?.title)===title
        && artistMatchKey(existing?.artist)===artistKey);
      if(index<0)return false;
      const existing=state.searchResults[index];
      if(sourcePriority(track?.source)>sourcePriority(existing?.source)){
        state.trackMap.delete(existing.uid);
        state.searchResults.splice(index,1);
        return false;
      }
      return true;
    }

    // 网易云搜索：通过同源服务端代理
    async function searchNetease(kw, page, num, token=searchRequestToken){
      const requestLimit=Math.max(1,page||1)*Math.max(1,num||10);
      const url=`/api/music?action=netease_search&q=${encodeURIComponent(kw)}&limit=${encodeURIComponent(requestLimit)}`;
      let added=0;

      function pickQueryParam(rawUrl, key){
        if(!rawUrl)return '';
        try{
          return new URL(rawUrl, window.location.href).searchParams.get(key) || '';
        }catch(e){
          const m=String(rawUrl).match(new RegExp('[?&]'+key+'=([^&]+)'));
          return m ? decodeURIComponent(m[1]) : '';
        }
      }

      try{
        const res=await fetchWithTimeout(url,{},10000);
        const json=await res.json();
        if(token!==searchRequestToken)return 0;
        const rows=Array.isArray(json)?json:json?.data;
        if(!Array.isArray(rows))return 0;

        rows.forEach((it, idx)=>{
          if(token!==searchRequestToken)return;
          const songId = pickQueryParam(it.url, 'id') || String(it.id||it.songid||it.song_id||it.url_id||'').trim();
          if(!/^\d{1,20}$/.test(songId))return;
          const uid=`netease-${songId}`;
          if(state.trackMap.has(uid))return;

          const track={
            uid,
            source:'netease',
            displayIndex:idx+1,
            keyword:kw,

            songid:songId,
            title:it.name||it.title||'',
            artist:Array.isArray(it.artist)?it.artist.join(' / '):(it.artist||it.author||''),
            album:'',

            cover:it.pic||it.cover||it.coverUrl||null,
            audioUrl:`/api/music?action=netease_audio&id=${encodeURIComponent(songId)}`,
            lrc:null,
            lrcUrl:`/api/music?action=netease_lyric&id=${encodeURIComponent(songId)}`,

            detailsLoaded:false,
            quality:null,
            qualityLabel:null
          };
          if(isNoisySearchTrack(track))return;
          if(isDuplicateSearchTrack(track))return;
          state.trackMap.set(uid,track);
          state.searchResults.push(track);
          added++;
        });

      }catch(e){console.error('netease proxy search',e);}
      return added;
    }

    // 界面上的「QQ音乐」入口现在由 QQ源 提供数据。
    // 保留 source:'qq' 与原有文案，后端换成 joox_search。
    async function searchQQ(kw, limit, token=searchRequestToken) {
      const url=`/api/music?action=joox_search&q=${encodeURIComponent(kw)}&limit=${encodeURIComponent(limit)}`;
      let added=0;
      try{
        const res=await fetchWithTimeout(url,{},12000);
        const json=await res.json();
        if(token!==searchRequestToken)return 0;
        if(!res.ok||json.code!==200||!Array.isArray(json.data))throw new Error(json.error||'QQ源 搜索失败');
        json.data.forEach((it,idx)=>{
          if(token!==searchRequestToken)return;
          const mid=String(it.songmid||'').trim();
          if(!mid)return;
          const uid=`qq-${mid}`;
          if(state.trackMap.has(uid))return;
          const index=Number(it.index)||idx+1;
          const track={
            uid,
            source:'qq',
            displayIndex:idx+1,
            keyword:kw,
            qqSearchKey:kw,
            jooxIndex:index,
            qqIndex:index,
            qqId:mid,
            songid:String(it.songid||mid),
            songMid:mid,
            mediaMid:mid,
            title:it.title||'',
            artist:it.artist||'',
            album:it.album||'',
            cover:null,
            duration:Number(it.duration)||0,
            audioUrl:null,
            lrc:null,
            lrcUrl:null,
            detailsLoaded:false,
            quality:null,
            qualityLabel:null,
            qqQualityText:null,
            pay:null,
            resolverSource:'joox'
          };
          if(isNoisySearchTrack(track))return;
          if(isDuplicateSearchTrack(track))return;
          state.trackMap.set(uid,track);
          state.searchResults.push(track);
          added++;
        });
      }catch(e){
        console.error('joox search pool',e);
      }
      return added;
    }

    // 酷我 / 咪咕：服务端直连官方搜索（可翻页、带官网封面），
    // 播放时再由 apicx 按「歌名 + 歌手」匹配出完整版。
    async function searchApicxSource(source, kw, limit, page, token=searchRequestToken){
      const action=source==='kuwo'?'kuwo_search':'migu_search';
      let added=0;
      try{
        const params=new URLSearchParams({action,q:kw,limit:String(limit),page:String(page||1)});
        const res=await fetchWithTimeout(`/api/music?${params}`,{},15000);
        const json=await res.json().catch(()=>null);
        if(token!==searchRequestToken)return 0;
        if(!res.ok||json?.code!==200||!Array.isArray(json.data))throw new Error(json?.error||`${source} 搜索失败`);
        json.data.forEach((it,idx)=>{
          if(token!==searchRequestToken)return;
          const index=Number(it.index)||idx+1;
          const songid=String(it.songid||'').trim();
          const uid=`${source}-${songid||index}-${normalizeMusicMatchText(it.title)}`;
          if(state.trackMap.has(uid))return;
          const playQuery=[it.title||'',it.artist||''].join(' ').trim();
          const audioParams={action:`${source}_audio`,q:playQuery};
          if(it.title)audioParams.title=it.title;
          if(it.artist)audioParams.artist=it.artist;
          const lrcParams={action:`${source}_lyric`,q:playQuery};
          if(it.title)lrcParams.title=it.title;
          if(it.artist)lrcParams.artist=it.artist;
          const track={
            uid,
            source,
            displayIndex:index,
            keyword:kw,
            apicxSearchKey:playQuery,
            songid,
            title:it.title||'',
            artist:it.artist||'',
            album:it.album||'',
            cover:it.cover||null,
            duration:Number(it.duration)||0,
            audioUrl:`/api/music?${new URLSearchParams(audioParams)}`,
            lrc:null,
            lrcUrl:`/api/music?${new URLSearchParams(lrcParams)}`,
            detailsLoaded:false,
            quality:null,
            qualityLabel:null,
            playbackSource:source
          };
          if(isNoisySearchTrack(track))return;
          if(isDuplicateSearchTrack(track))return;
          state.trackMap.set(uid,track);
          state.searchResults.push(track);
          added++;
        });
      }catch(e){
        console.error(source+' search pool',e);
      }
      return added;
    }

    // ===================== 聚合搜索 =====================

    async function searchAllSources(reset){
      if(!state.searchKeyword){
        // 空关键词 = 回到发现页，而不是反复弹「请先输入关键词」。
        state.searchResults=[];
        state.trackMap.clear();
        state.noMoreResults=false;
        state.selectedSearchUids.clear();
        updateBatchToolbar();
        renderMiniSearchList();
        return;
      }
      const enabled=Object.keys(state.enabledSources).filter(k=>state.enabledSources[k]);
      if(!enabled.length){showToast(t('searchStatusNoSource'));return;}
      if(state.searchInProgress&&!reset)return;
      if(reset)searchRequestToken+=1;
      const requestToken=searchRequestToken;
      state.searchInProgress=true;
      dom.searchStatus.textContent=t('searchStatusSearching');

      if(reset){
        Object.keys(state.perSourceCurrentLimit)
          .forEach(k=>state.perSourceCurrentLimit[k]=state.perSourceLimit);
        Object.keys(state.perSourcePage).forEach(k=>state.perSourcePage[k]=1);

        state.searchResults=[];
        state.trackMap.clear();
        state.noMoreResults=false;
        state.selectedSearchUids.clear();
        updateBatchToolbar();
        renderMiniSearchList();
      }

      const kw=state.searchKeyword;
      const tasks=[];
      for(const s of enabled){
        const limit=state.perSourceCurrentLimit[s]||state.perSourceLimit;
        if(s==='netease')tasks.push(searchNetease(kw, state.perSourcePage.netease||1, state.perSourceLimit, requestToken));
        if(s==='qq')tasks.push(searchQQ(kw,limit,requestToken));
        if(s==='kuwo'||s==='migu')tasks.push(searchApicxSource(s,kw,limit,state.perSourcePage[s]||1,requestToken));
      }
      let added=0;
      try{
        const res=await Promise.all(tasks);
        added=res.reduce((a,b)=>a+(b||0),0);
      }catch(e){
        console.error(e);
        showToast(t('toastSearchError'));
      }

      if(requestToken!==searchRequestToken)return;
      state.searchInProgress=false;
      dom.searchStatus.textContent=t('searchStatusDone');
      renderMiniSearchList();
      renderPlaylistList();
      updateBatchToolbar();
      state.noMoreResults=added===0;
    }

    // ===================== 各平台详情 =====================

    // 网易云详情：搜索结果已返回播放、封面、歌词接口，这里只补全缓存歌曲和歌词内容
    async function fetchNeteaseDetails(track){
      if(track.songid){
        if(!track.audioUrl)track.audioUrl=`/api/music?action=netease_audio&id=${encodeURIComponent(track.songid)}`;
        if(!track.lrcUrl)track.lrcUrl=`/api/music?action=netease_lyric&id=${encodeURIComponent(track.songid)}`;
      }



      if(!track.lrc && track.lrcUrl){
        try{
          const lr=await fetchWithTimeout(track.lrcUrl,{},20000);
          const contentType=(lr.headers.get('content-type')||'').toLowerCase();
          if(contentType.includes('json')){
            const lj=await lr.json();
            track.lrc =
              (typeof lj === 'string' ? lj : null) ||
              lj?.lrc ||
              lj?.lyric ||
              lj?.data?.lrc ||
              lj?.data?.lyric ||
              (typeof lj?.data === 'string' ? lj.data : null) ||
              track.lrc ||
              null;
          }else{
            track.lrc=await lr.text();
          }
        }catch(e){
          console.warn('netease proxy lyric fetch failed', e);
        }
      }

      track.detailsLoaded=true;
    }

    // 「QQ音乐」入口的实际音源：QQ源。
    // 播放地址直接指向同源 joox_audio，由服务端按关键词 + 结果序号取流。
    // 封面和歌词独立于音源解析：本地播放、解析失败时也要能补上。
    async function refreshQqMetadata(track){
      if(!track)return;
      const keyword=(track.qqSearchKey||track.keyword||`${track.title||''} ${track.artist||''}`).trim();
      const index=Number(track.jooxIndex)||Number(track.displayIndex)||1;
      const tasks=[];
      if(!track.cover){
        const memo=coverMemo.get(track.uid);
        if(memo)track.cover=memo;
        else tasks.push((async()=>{
          try{
            const coverParams=new URLSearchParams({action:'cover_lookup',title:track.title||'',artist:track.artist||''});
            if(track.duration)coverParams.set('duration',String(track.duration));
            const coverResponse=await fetchWithTimeout(`/api/music?${coverParams}`,{},12000);
            const coverJson=await coverResponse.json().catch(()=>null);
            const cover=coverJson?.data?.cover||'';
            if(cover){
              track.cover=cover;
              coverMemo.set(track.uid,cover);
            }
          }catch(error){
            console.warn('cover lookup unavailable',error);
          }
        })());
      }
      if(!track.lrc&&keyword){
        tasks.push((async()=>{
          try{
            const lyricParams=new URLSearchParams({action:'joox_lyric',q:keyword,n:String(index)});
            if(track.title)lyricParams.set('title',track.title);
            if(track.artist)lyricParams.set('artist',track.artist);
            if(track.duration)lyricParams.set('duration',String(track.duration));
            const lyricResponse=await fetchWithTimeout(`/api/music?${lyricParams}`,{},25000);
            const lyricJson=await lyricResponse.json().catch(()=>null);
            const lyric=lyricJson?.data?.lyric||'';
            if(lyric)track.lrc=lyric;
          }catch(error){
            console.warn('lyric lookup unavailable',error);
          }
        })());
      }
      if(tasks.length)await Promise.allSettled(tasks);
    }

    async function fetchQQDetails(track,options={}) {
      const keyword=(track.qqSearchKey||track.keyword||`${track.title||''} ${track.artist||''}`).trim();
      const index=Number(track.jooxIndex)||Number(track.displayIndex)||1;
      if(!keyword)throw new Error('QQ源 关键词缺失');
      const params=new URLSearchParams({action:'joox_audio',q:keyword,n:String(index)});
      if(track.title)params.set('title',track.title);
      if(track.artist)params.set('artist',track.artist);
      const audioUrl=`/api/music?${params}`;
      Object.assign(track,{
        audioUrl,
        audioCandidates:[audioUrl],
        playbackSource:'qq',
        lrcUrl:null,
        quality:track.quality||null,
        qualityLabel:track.qualityLabel||null
      });
      await refreshQqMetadata(track);
      // 歌词和封面都落定后再标记就绪，否则播放路径会提前返回、歌词渲染成空。
      track.detailsLoaded=true;
    }

    // 常见繁简差异（平台返回的歌手/歌名繁简不一），匹配前统一成简体，
    // 避免「周杰倫」对不上「周杰伦」、「說好的幸福呢」对不上「说好的幸福呢」。
    const TRADITIONAL_CHARS=(()=>{
      const pairs=[
        '傑杰','倫伦','陳陈','華华','鄧邓','張张','劉刘','謙谦','孫孙','楊杨','黃黄','龍龙','鳳凤','許许','齊齐','羅罗','葉叶','趙赵','藍蓝','雲云','韓韩','貝贝','蕭萧','馮冯','鄒邹','鄭郑','謝谢','鍾钟','譚谭','陸陆','賈贾','嚴严','歐欧','陽阳','馬马','韋韦','蘇苏','顧顾','錢钱','湯汤','盧卢','蔣蒋','範范','莊庄','龔龚',
        '說说','愛爱','夢梦','淚泪','聽听','見见','讓让','這这','過过','還还','麼么','嗎吗','誰谁','給给','對对','時时','間间','開开','關关','難难','無无','為为','從从','會会','裡里','裏里','來来','後后','個个','們们','妳你',
        '長长','場场','車车','塵尘','稱称','遲迟','齒齿','衝冲','蟲虫','醜丑','儲储','處处','傳传','創创','純纯','詞词','錯错','達达','帶带','單单','擔担','膽胆','彈弹','當当','黨党','導导','島岛','燈灯','敵敌','遞递','點点','電电','調调','疊叠','東东','動动','獨独','讀读','斷断','隊队','噸吨','奪夺','兒儿','爾尔','發发','罰罚','飛飞','費费','紛纷','墳坟','奮奋','憤愤','豐丰','風风','婦妇','復复','複复','該该','蓋盖','趕赶','夠够','溝沟','構构','購购','觀观','館馆','慣惯','廣广','規规','歸归','貴贵','國国','漢汉','號号','畫画','話话','懷怀','壞坏','歡欢','環环','換换','喚唤','揮挥','輝辉','毀毁','繪绘','獲获','貨货','禍祸','擊击','機机','積积','極极','際际','繼继','紀纪','記记','濟济','計计','價价','駕驾','堅坚','監监','減减','簡简','鍵键','將将','獎奖','講讲','醬酱','膠胶','澆浇','驕骄','嬌娇','腳脚','較较','階阶','節节','潔洁','結结','屆届','緊紧','僅仅','進进','盡尽','勁劲','驚惊','經经','鏡镜','競竞','靜静','舊旧','劇剧','據据','懼惧','覺觉','決决','絕绝','軍军','凱凯','顆颗','殼壳','課课','墾垦','懇恳','庫库','誇夸','塊块','寬宽','礦矿','虧亏','擴扩','闊阔','賴赖','欄栏','爛烂','勞劳','樂乐','類类','離离','禮礼','麗丽','歷历','曆历','勵励','連连','聯联','戀恋','練练','煉炼','糧粮','兩两','輛辆','諒谅','療疗','遼辽','獵猎','臨临','鄰邻','靈灵','嶺岭','領领','樓楼','蘆芦','爐炉','錄录','慮虑','亂乱','輪轮','論论','邏逻','媽妈','罵骂','買买','賣卖','邁迈','麥麦','滿满','貓猫','沒没','謎谜','門门','悶闷','夢梦','麵面','廟庙','滅灭','鳴鸣','謀谋','畝亩','納纳','鬧闹','腦脑','寧宁','擬拟','釀酿','鳥鸟','農农','濃浓','諾诺','盤盘','龐庞','賠赔','噴喷','鵬鹏','騙骗','飄飘','頻频','貧贫','評评','憑凭','撲扑','樸朴','譜谱','騎骑','豈岂','啟启','氣气','棄弃','遷迁','僑侨','橋桥','簽签','淺浅','槍枪','牆墙','搶抢','強强','竊窃','親亲','輕轻','慶庆','窮穷','區区','驅驱','趨趋','權权','勸劝','卻却','確确','擾扰','熱热','認认','榮荣','軟软','灑洒','薩萨','賽赛','傘伞','喪丧','掃扫','澀涩','殺杀','紗纱','曬晒','傷伤','賞赏','燒烧','紹绍','捨舍','設设','紳绅','審审','聲声','勝胜','聖圣','師师','詩诗','屍尸','實实','識识','勢势','視视','試试','飾饰','適适','釋释','壽寿','獸兽','書书','屬属','數数','樹树','帥帅','雙双','順顺','碩硕','爍烁','絲丝','飼饲','鬆松','聳耸','頌颂','訟讼','訴诉','雖虽','隨随','歲岁','損损','縮缩','瑣琐','鎖锁','臺台','颱台','態态','攤摊','灘滩','壇坛','歎叹','嘆叹','燙烫','濤涛','討讨','騰腾','題题','體体','條条','貼贴','鐵铁','廳厅','銅铜','統统','頭头','圖图','塗涂','團团','頹颓','脫脱','鴕鸵','馱驮','駝驼','橢椭','窪洼','襪袜','彎弯','灣湾','頑顽','萬万','網网','違违','圍围','偉伟','偽伪','衛卫','聞闻','紋纹','穩稳','問问','甕瓮','烏乌','嗚呜','蕪芜','吳吴','塢坞','霧雾','務务','誤误','錫锡','犧牺','襲袭','習习','係系','戲戏','細细','蝦虾','轄辖','峽峡','狹狭','廈厦','鮮鲜','纖纤','鹹咸','賢贤','銜衔','顯显','險险','現现','獻献','縣县','餡馅','羨羡','憲宪','線线','廂厢','鑲镶','鄉乡','詳详','響响','項项','蕭萧','銷销','曉晓','嘯啸','蠍蝎','協协','挾挟','攜携','脅胁','諧谐','寫写','瀉泻','謝谢','鋅锌','釁衅','興兴','洶汹','鏽锈','繡绣','虛虚','噓嘘','須须','敘叙','緒绪','續续','軒轩','懸悬','選选','癬癣','絢绚','學学','勳勋','詢询','尋寻','馴驯','訓训','訊讯','遜逊','壓压','鴉鸦','鴨鸭','啞哑','亞亚','訝讶','煙烟','閹阉','鹽盐','顏颜','閻阎','豔艳','厭厌','硯砚','彥彦','諺谚','驗验','鴦鸯','揚扬','瘍疡','養养','癢痒','樣样','瑤瑶','搖摇','堯尧','遙遥','窯窑','謠谣','藥药','爺爷','頁页','業业','醫医','銥铱','頤颐','遺遗','儀仪','蟻蚁','藝艺','億亿','憶忆','義义','詣诣','議议','誼谊','譯译','異异','繹绎','蔭荫','陰阴','銀银','飲饮','隱隐','櫻樱','嬰婴','鷹鹰','應应','纓缨','瑩莹','螢萤','營营','熒荧','蠅蝇','贏赢','穎颖','喲哟','擁拥','傭佣','癰痈','踴踊','詠咏','湧涌','憂忧','優优','郵邮','鈾铀','猶犹','遊游','誘诱','於于','輿舆','魚鱼','漁渔','娛娱','與与','嶼屿','語语','籲吁','禦御','獄狱','譽誉','預预','馭驭','鴛鸳','淵渊','轅辕','園园','員员','圓圆','緣缘','遠远','願愿','約约','躍跃','鑰钥','嶽岳','粵粤','悅悦','閱阅','鄖郧','勻匀','隕陨','運运','蘊蕴','韻韵','紮扎','雜杂','災灾','載载','攢攒','暫暂','贊赞','贓赃','髒脏','鑿凿','棗枣','竈灶','責责','擇择','則则','澤泽','賊贼','贈赠','劄札','詐诈','齋斋','債债','氈毡','盞盏','斬斩','輾辗','嶄崭','棧栈','戰战','綻绽','漲涨','帳帐','賬账','脹胀','蟄蛰','轍辙','鍺锗','貞贞','針针','偵侦','診诊','鎮镇','陣阵','掙挣','睜睁','猙狰','爭争','幀帧','證证','織织','職职','執执','紙纸','摯挚','擲掷','幟帜','質质','滯滞','終终','種种','腫肿','眾众','謅诌','軸轴','皺皱','晝昼','驟骤','豬猪','諸诸','誅诛','燭烛','矚瞩','囑嘱','貯贮','鑄铸','築筑','註注','駐驻','專专','磚砖','轉转','賺赚','樁桩','裝装','妝妆','壯壮','狀状','錐锥','贅赘','墜坠','綴缀','諄谆','準准','濁浊','茲兹','資资','漬渍','蹤踪','綜综','總总','縱纵','詛诅','組组','鑽钻',
        '鬥斗','剝剥','佈布','佔占','迴回','彙汇','夥伙','隻只','飢饥','跡迹','薑姜','儘尽','瞭了','釐厘','穀谷','劃划','幾几','捲卷','嘗尝','僱雇','滷卤','摺折','纔才','粧妆','菸烟','牠它','祇只','喫吃','囪囱','牀床','峯峰','羣群','氾泛','剋克','盃杯','祕秘','癡痴','矇蒙','濛蒙','繫系','鬱郁'
      ];
      const map=Object.create(null);
      for(const pair of pairs)map[pair[0]]=pair[1];
      // 主表漏掉的常见繁体/异体字，避免「擱淺」「説好的幸福呢」对不上简体版本。
      for(const pair of ['擱搁','説说','楓枫','爲为','髮发','別别','溫温','纏缠','綿绵','軀躯'])map[pair[0]]=pair[1];
      return map;
    })();
    const TRADITIONAL_CHAR_RE=new RegExp('['+Object.keys(TRADITIONAL_CHARS).join('')+']','g');
    const toSimplifiedChars=value=>String(value||'').replace(TRADITIONAL_CHAR_RE,ch=>TRADITIONAL_CHARS[ch]||ch);

    function normalizeMusicMatchText(value){
      return toSimplifiedChars(value).toLowerCase()
        .replace(/[\s\-—_·•()（）【】\[\]《》'".,，。:：;；!?！？]/g,'');
    }

    function scoreMatchedTrackCandidate(track,candidate){
      const targetTitle=normalizeMusicMatchText(track.title);
      const targetArtist=normalizeMusicMatchText(track.artist);
      const title=normalizeMusicMatchText(candidate.song_title||candidate.song_name||candidate.name||candidate.title);
      const artist=normalizeMusicMatchText(candidate.singer_name||candidate.artist);
      let score=0;
      if(title===targetTitle)score+=100;
      else if(title&&targetTitle&&(title.includes(targetTitle)||targetTitle.includes(title)))score+=45;
      if(artist===targetArtist)score+=50;
      else if(artist&&targetArtist&&(artist.includes(targetArtist)||targetArtist.includes(artist)))score+=24;
      return score;
    }

    // 汽水分享页通常不暴露可直接播放的音源 ID，首次播放时按歌名和歌手匹配。
    async function fetchQishuiDetails(track){
      if(!track.qqId){
        const keyword=(track.keyword||`${track.title||''} ${track.artist||''}`).trim();
        const response=await fetchWithTimeout(`/api/music?action=qq_search&q=${encodeURIComponent(keyword)}&limit=20`,{},10000);
        const json=await response.json();
        const candidates=Array.isArray(json?.data)?json.data:[];
        const matched=candidates
          .filter(item=>item&&item.mid)
          .map(item=>({item,score:scoreMatchedTrackCandidate(track,item)}))
          .sort((a,b)=>b.score-a.score)[0];
        if(!matched||matched.score<45)throw new Error('qishui track match failed');
        track.qqId=matched.item.mid;
        track.songMid=matched.item.mid;
        track.qqSearchKey=keyword;
      }
      await fetchQQDetails(track);
    }

    let audioCandidateIndex=0;
    const coverMemo=new Map();

    function neteaseCandidateTitle(item){
      return String(item?.name||item?.title||'').trim();
    }
    function neteaseCandidateArtist(item){
      if(Array.isArray(item?.artist))return item.artist.join(' / ').trim();
      return String(item?.artist||item?.author||'').trim();
    }

    function scoreNeteaseMatch(track,item){
      const targetTitle=normalizeMusicMatchText(track.title);
      const targetArtist=normalizeMusicMatchText(track.artist);
      const title=normalizeMusicMatchText(neteaseCandidateTitle(item));
      const artist=normalizeMusicMatchText(neteaseCandidateArtist(item));
      let score=0;
      if(title===targetTitle)score+=100;
      else if(title&&targetTitle&&(title.includes(targetTitle)||targetTitle.includes(title)))score+=45;
      if(artist===targetArtist)score+=50;
      else if(artist&&targetArtist&&(artist.includes(targetArtist)||targetArtist.includes(artist)))score+=24;
      return score;
    }

    // 只在歌手也能对上时才用网易云版本兜底，避免把原唱换成同名翻唱。
    function neteaseArtistMatches(track,item){
      const target=normalizeMusicMatchText(track.artist);
      const artist=normalizeMusicMatchText(neteaseCandidateArtist(item));
      if(!target||!artist)return false;
      return artist===target||artist.includes(target)||target.includes(artist);
    }

    // QQ 音源解析失败时，用同一首歌的网易云版本兜底。
    // 第三方 QQ 取流接口经常只返回 403，而网易云的公开接口通常可用。
    async function fetchNeteaseFallback(track){
      const query=[track.title,track.artist].filter(Boolean).join(' ').trim();
      if(!query)throw new Error('Netease fallback query is empty');
      const response=await fetchWithTimeout(`/api/music?action=netease_search&q=${encodeURIComponent(query)}&limit=10`,{},15000);
      const json=await response.json().catch(()=>null);
      const rows=Array.isArray(json?.data)?json.data:[];
      const best=rows
        .filter(item=>item&&item.url&&neteaseArtistMatches(track,item))
        .map(item=>({item,score:scoreNeteaseMatch(track,item)}))
        .sort((a,b)=>b.score-a.score)[0];
      if(!best||best.score<40)throw new Error('Netease fallback match failed');
      const id=/(?:[?&]id=)(\d+)/.exec(String(best.item.url))?.[1]||'';
      if(!id)throw new Error('Netease fallback id missing');
      const audioUrl=`/api/music?action=netease_audio&id=${id}`;
      Object.assign(track,{
        audioUrl,
        audioCandidates:[audioUrl],
        playbackSource:'netease',
        lrcUrl:`/api/music?action=netease_lyric&id=${id}`,
        lrc:null,
        detailsLoaded:true
      });
      showToast(t('toastNeteaseFallback'));
      try{
        const lyricResponse=await fetchWithTimeout(track.lrcUrl,{},10000);
        const lyricJson=await lyricResponse.json().catch(()=>null);
        const lyric=lyricJson?.data?.lyric||'';
        if(lyric)track.lrc=lyric;
      }catch(error){
        console.warn('Netease fallback lyric unavailable',error);
      }
      return best.item;
    }

    // 本地文件 blob 按歌曲缓存；解析下一首时不能回收正在播放的那个。
    const localBlobUrls=new Map();

    function rememberLocalBlob(uid,url){
      const previous=localBlobUrls.get(uid);
      if(previous&&previous!==url)URL.revokeObjectURL(previous);
      localBlobUrls.set(uid,url);
      if(localBlobUrls.size>4){
        for(const [key,value] of localBlobUrls){
          if(key===uid)continue;
          URL.revokeObjectURL(value);
          localBlobUrls.delete(key);
          break;
        }
      }
    }

    function sniffAudioType(buffer,name){
      const bytes=new Uint8Array(buffer.slice(0,12));
      const ascii=(start,length)=>String.fromCharCode(...bytes.slice(start,start+length));
      if(ascii(0,4)==='fLaC')return 'audio/flac';
      if(ascii(0,4)==='OggS')return 'audio/ogg';
      if(ascii(0,3)==='ID3')return 'audio/mpeg';
      if(bytes[0]===0xff&&(bytes[1]&0xe0)===0xe0)return 'audio/mpeg';
      if(ascii(4,4)==='ftyp')return 'audio/mp4';
      if(ascii(0,4)==='RIFF')return 'audio/wav';
      return String(name||'').toLowerCase().endsWith('.flac')?'audio/flac':'audio/mpeg';
    }

    // 桌面端：播放前先在默认下载目录里找同名歌曲，找到就直接用本地文件。
    async function resolveLocalAudio(track){
      if(!window.haloDesktop?.findLocalTrack)return;
      if(track.localAudio)return;
      const name=[track.artist,track.title].filter(Boolean).join(' - ').trim();
      if(!name)return;
      try{
        const found=await window.haloDesktop.findLocalTrack(name);
        if(!found?.path)return;
        const buffer=await window.haloDesktop.readLocalTrack(found.path);
        if(!buffer)return;
        const type=sniffAudioType(buffer,found.name);
        const blobUrl=URL.createObjectURL(new Blob([buffer],{type}));
        rememberLocalBlob(track.uid,blobUrl);
        track.localAudio=blobUrl;
        track.localFileName=found.name;
      }catch(error){
        console.warn('local track lookup failed',error);
      }
    }

    // 只根据已有字段推算播放地址，不发任何网络请求。
    // iOS 后台自动切歌必须在 ended 事件的同一轮任务里调用 play()，等详情接口返回就来不及了。
    function primeTrackAudioUrl(track){
      if(!track)return '';
      // 桌面端先匹配下载目录里的同名文件，不能直接用在线地址抢跑。
      if(window.haloDesktop?.findLocalTrack)return track.localAudio||'';
      if(track.localAudio){
        track.audioUrl=track.localAudio;
        track.audioCandidates=[track.localAudio];
        return track.audioUrl;
      }
      if(track.audioUrl)return track.audioUrl;
      if(track.source==='netease'&&track.songid){
        track.audioUrl=`/api/music?action=netease_audio&id=${encodeURIComponent(track.songid)}`;
        if(!track.lrcUrl)track.lrcUrl=`/api/music?action=netease_lyric&id=${encodeURIComponent(track.songid)}`;
        if(!track.audioCandidates?.length)track.audioCandidates=[track.audioUrl];
        return track.audioUrl;
      }
      if(track.source==='kuwo'||track.source==='migu'){
        const keyword=(track.apicxSearchKey||track.keyword||`${track.title||''} ${track.artist||''}`).trim();
        if(keyword){
          const params={action:`${track.source}_audio`,q:keyword};
          if(Number(track.apicxIndex)>0)params.n=String(track.apicxIndex);
          if(track.title)params.title=track.title;
          if(track.artist)params.artist=track.artist;
          const audioUrl=`/api/music?${new URLSearchParams(params)}`;
          track.audioUrl=audioUrl;
          track.audioCandidates=[audioUrl];
          return audioUrl;
        }
      }
      const isQQLike=track.source==='qq'||(track.source==='qishui'&&track.qqId);
      if(isQQLike){
        const keyword=(track.qqSearchKey||track.keyword||`${track.title||''} ${track.artist||''}`).trim();
        const index=Number(track.jooxIndex)||Number(track.displayIndex)||1;
        if(!keyword)return '';
        const audioUrl=`/api/music?${new URLSearchParams({action:'joox_audio',q:keyword,n:String(index),title:track.title||'',artist:track.artist||''})}`;
        track.audioUrl=audioUrl;
        track.audioCandidates=[audioUrl];
        return audioUrl;
      }
      return '';
    }

    // 酷我 / 咪咕详情：播放地址由服务端按关键词+序号解析并 302 到 CDN，
    // 歌词和封面从同一份详情缓存里取。
    async function fetchApicxDetails(track,options={}){
      const keyword=(track.apicxSearchKey||track.keyword||`${track.title||''} ${track.artist||''}`).trim();
      const audioParams={action:`${track.source}_audio`,q:keyword};
      if(Number(track.apicxIndex)>0)audioParams.n=String(track.apicxIndex);
      if(track.title)audioParams.title=track.title;
      if(track.artist)audioParams.artist=track.artist;
      // 播放失败重试时强制绕过服务端的直链缓存，重新解析。
      if(options.forceRefresh)audioParams.refresh='1';
      track.audioUrl=`/api/music?${new URLSearchParams(audioParams)}`;
      track.audioCandidates=[track.audioUrl];
      track.playbackSource=track.source;
      if(!track.lrcUrl){
        const lrcParams={action:`${track.source}_lyric`,q:keyword};
        if(track.title)lrcParams.title=track.title;
        if(track.artist)lrcParams.artist=track.artist;
        track.lrcUrl=`/api/music?${new URLSearchParams(lrcParams)}`;
      }
      if(!track.lrc&&track.lrcUrl){
        // 上游详情偶发超时：失败后隔 1.2s 再试一次，别让歌词永久缺失。
        for(let attempt=0;attempt<2&&!track.lrc;attempt+=1){
          try{
            const lr=await fetchWithTimeout(track.lrcUrl,{},20000);
            const lj=await lr.json().catch(()=>null);
            const lyric=lj?.data?.lyric||lj?.lyric||'';
            if(lyric)track.lrc=lyric;
            if(!track.cover&&lj?.data?.cover)track.cover=lj.data.cover;
          }catch(e){
            console.warn(track.source+' lyric fetch failed',e);
            if(attempt===0)await new Promise(resolve=>setTimeout(resolve,1200));
          }
        }
      }
      track.detailsLoaded=true;
    }

    async function ensureTrackDetails(track, options={}){
      // 本地导入的文件没有在线详情，直接按已就绪处理。
      if(track.source==='local'){
        track.detailsLoaded=true;
        return;
      }
      if(!options.forceRefresh && track.detailsLoaded && track.audioUrl && (track.lrc || !track.lrcUrl)) return;
      if(!options.silent)dom.playerStatus.textContent=t('playerStatusLoading');
      if(!options.forceRefresh)await resolveLocalAudio(track);
      try{
        if(track.source==='netease') await fetchNeteaseDetails(track);
        else if(track.source==='qishui') await fetchQishuiDetails(track);
        else if(track.source==='kuwo'||track.source==='migu') await fetchApicxDetails(track,options);
        else {
          try{
            await fetchQQDetails(track,options);
          }catch(error){
            if(track.localAudio)throw error;
            if(track.source!=='qq')throw error;
            try{
              await fetchNeteaseFallback(track);
              return;
            }catch(neteaseError){
              console.warn('Netease fallback unavailable',neteaseError);
              track._neteaseFallbackError=neteaseError?.message||'netease fallback failed';
              throw error;
            }
          }
        }
      }catch(e){
        // 本地已有文件时，网络元数据失败不影响播放。
        if(!track.localAudio){
          console.warn(track.source+' 详情解析失败',e);
          throw e;
        }
        console.warn('metadata unavailable, playing local file',e);
      }
      if(track.localAudio&&track.source==='qq'&&(!track.cover||!track.lrc)){
        await refreshQqMetadata(track);
      }
      if(track.localAudio){
        track.audioUrl=track.localAudio;
        track.audioCandidates=[track.localAudio];
        track.detailsLoaded=true;
      }
    }

    // ===================== 下载 / 离线缓存 =====================

    // 下载的歌会同时存一份到 IndexedDB：列表据此标记“已下载”，离线时也能直接播放。
    const OFFLINE_DB_NAME='halo-music-offline';
    const OFFLINE_DB_VERSION=1;
    const OFFLINE_STORE='tracks';
    const OFFLINE_URL_LIMIT=6;
    const OFFLINE_COVER_CACHE='halo-covers-v1';
    // 已下载歌曲的本地镜像索引：IndexedDB 被系统清掉后，还能据此提示并重新下载。
    const OFFLINE_LIBRARY_KEY='halo-music-offline-library-v1';
    const offlineUids=new Set();
    const offlineUrlCache=new Map();
    // 下载时一并保存的歌词/封面（封面转成 data URL，随记录持久化）。
    const offlineMetaCache=new Map();
    const lostOfflineIndex=new Map();
    const promptedLostUids=new Set();
    const downloadingUids=new Set();
    let offlineDbPromise=null;
    let offlineIndexLoaded=false;
    let offlineIndexPromise=null;

    function openOfflineDb(){
      if(offlineDbPromise)return offlineDbPromise;
      offlineDbPromise=new Promise((resolve,reject)=>{
        if(!window.indexedDB){reject(new Error('IndexedDB unavailable'));return;}
        const request=window.indexedDB.open(OFFLINE_DB_NAME,OFFLINE_DB_VERSION);
        request.onupgradeneeded=()=>{
          const db=request.result;
          if(!db.objectStoreNames.contains(OFFLINE_STORE))db.createObjectStore(OFFLINE_STORE,{keyPath:'uid'});
        };
        request.onsuccess=()=>resolve(request.result);
        request.onerror=()=>reject(request.error||new Error('IndexedDB open failed'));
      }).catch(error=>{
        offlineDbPromise=null;
        throw error;
      });
      return offlineDbPromise;
    }

    function idbRequest(request){
      return new Promise((resolve,reject)=>{
        request.onsuccess=()=>resolve(request.result);
        request.onerror=()=>reject(request.error||new Error('IndexedDB request failed'));
      });
    }

    // 镜像会被“同名不同平台”匹配频繁读取，按原始字符串缓存，避免每次重新解析。
    let offlineMirrorRaw=null;
    let offlineMirrorList=[];
    function readOfflineLibraryMirror(){
      try{
        const raw=localStorage.getItem(OFFLINE_LIBRARY_KEY)||'';
        if(raw===offlineMirrorRaw)return offlineMirrorList;
        const list=raw?JSON.parse(raw):[];
        offlineMirrorRaw=raw;
        offlineMirrorList=Array.isArray(list)?list.filter(item=>item&&item.uid):[];
        return offlineMirrorList;
      }catch(error){
        offlineMirrorRaw=null;
        offlineMirrorList=[];
        return offlineMirrorList;
      }
    }

    function writeOfflineLibraryMirror(list){
      try{localStorage.setItem(OFFLINE_LIBRARY_KEY,JSON.stringify(list));}catch(error){}
      offlineMirrorRaw=null;
      offlineMirrorList=[];
    }

    function rememberOfflineLibrary(track,extra={}){
      if(!track?.uid)return;
      const list=readOfflineLibraryMirror().filter(item=>item.uid!==track.uid);
      list.push({
        uid:track.uid,
        title:track.title||'',
        artist:track.artist||'',
        size:Number(extra.size)||0,
        savedAt:Number(extra.savedAt)||Date.now(),
        track:serializeTrack(track)
      });
      writeOfflineLibraryMirror(list);
    }

    function forgetOfflineLibrary(uid){
      const key=String(uid);
      writeOfflineLibraryMirror(readOfflineLibraryMirror().filter(item=>item.uid!==key));
    }

    function mirrorTrack(item){
      const track=deserializeTrack(item?.track);
      if(track&&track.uid)return track;
      if(!item?.uid)return null;
      return {
        uid:String(item.uid),
        source:'local',
        title:item.title||String(item.uid),
        artist:item.artist||'',
        album:'',
        cover:null,
        audioUrl:null,
        lrc:null,
        lrcUrl:null,
        detailsLoaded:true
      };
    }

    function hasOfflineTrack(uid){
      return Boolean(uid)&&offlineUids.has(String(uid));
    }

    function loadOfflineIndex(){
      offlineIndexPromise=(async()=>{
        try{
          const db=await openOfflineDb();
          const keys=await idbRequest(db.transaction(OFFLINE_STORE,'readonly').objectStore(OFFLINE_STORE).getAllKeys());
          offlineUids.clear();
          (keys||[]).forEach(key=>offlineUids.add(String(key)));
        }catch(error){
          console.warn('offline index unavailable',error);
        }
        // 镜像里有、IndexedDB 里没有 = 缓存被系统或用户清掉了。
        lostOfflineIndex.clear();
        readOfflineLibraryMirror().forEach(item=>{
          const key=String(item.uid);
          if(!offlineUids.has(key))lostOfflineIndex.set(key,item);
        });
        offlineIndexLoaded=true;
        return offlineUids;
      })();
      return offlineIndexPromise;
    }

    async function putOfflineTrack(track,blob,extra={}){
      const meta={lrc:extra.lrc||'',cover:extra.cover||''};
      const savedAt=Date.now();
      const db=await openOfflineDb();
      await new Promise((resolve,reject)=>{
        const tx=db.transaction(OFFLINE_STORE,'readwrite');
        tx.objectStore(OFFLINE_STORE).put({
          uid:track.uid,
          title:track.title||'',
          artist:track.artist||'',
          type:blob.type||'',
          size:blob.size||0,
          savedAt,
          lrc:meta.lrc,
          cover:meta.cover,
          blob
        });
        tx.oncomplete=()=>resolve();
        tx.onerror=()=>reject(tx.error||new Error('offline write failed'));
        tx.onabort=()=>reject(tx.error||new Error('offline write aborted'));
      });
      offlineUids.add(String(track.uid));
      offlineMetaCache.set(String(track.uid),meta);
      lostOfflineIndex.delete(String(track.uid));
      promptedLostUids.delete(String(track.uid));
      rememberOfflineLibrary(track,{size:blob.size||0,savedAt});
    }

    async function readOfflineTrack(uid){
      const db=await openOfflineDb();
      return idbRequest(db.transaction(OFFLINE_STORE,'readonly').objectStore(OFFLINE_STORE).get(String(uid)));
    }

    function rememberOfflineUrl(uid,url){
      const key=String(uid);
      const previous=offlineUrlCache.get(key);
      if(previous&&previous!==url)URL.revokeObjectURL(previous);
      offlineUrlCache.delete(key);
      offlineUrlCache.set(key,url);
      while(offlineUrlCache.size>OFFLINE_URL_LIMIT){
        let evicted=false;
        for(const [oldUid,oldUrl] of offlineUrlCache){
          if(oldUid===key)continue;
          // 正在播放的地址不能回收。
          if(dom.audio&&dom.audio.getAttribute('src')===oldUrl)continue;
          offlineUrlCache.delete(oldUid);
          URL.revokeObjectURL(oldUrl);
          evicted=true;
          break;
        }
        if(!evicted)break;
      }
    }

    // 本地副本按“歌名 + 歌手”复用（繁简、标点差异都归一化），
    // 同一首歌曲换一个平台也能直接用已有文件，不重复下载/预取。
    function offlineUidFor(track){
      if(!track?.uid)return '';
      const uid=String(track.uid);
      if(hasOfflineTrack(uid))return uid;
      const title=normalizeMusicMatchText(track.title);
      if(!title)return '';
      const artist=normalizeMusicMatchText(track.artist);
      let titleOnly='';
      for(const item of readOfflineLibraryMirror()){
        const itemUid=String(item.uid||'');
        if(!itemUid||!offlineUids.has(itemUid))continue;
        if(normalizeMusicMatchText(item.title)!==title)continue;
        const itemArtist=normalizeMusicMatchText(item.artist);
        if(itemArtist&&artist){
          if(itemArtist===artist)return itemUid;
          continue;
        }
        if(!titleOnly)titleOnly=itemUid;
      }
      return titleOnly;
    }

    // 本地副本里一并保存的歌词/封面，播放时直接套用，离线也不用请求接口。
    function applyOfflineMetadata(track,uid){
      const key=uid?String(uid):(track?.uid?String(track.uid):'');
      if(!key)return;
      const meta=offlineMetaCache.get(key);
      if(!meta)return;
      if(meta.lrc&&!track.lrc)track.lrc=meta.lrc;
      if(meta.cover)track.offlineCover=meta.cover;
    }

    async function ensureOfflineUrl(track){
      const uid=offlineUidFor(track);
      if(!uid)return '';
      const cached=offlineUrlCache.get(uid);
      if(cached){
        rememberOfflineUrl(uid,cached);
        applyOfflineMetadata(track,uid);
        return cached;
      }
      try{
        const record=await readOfflineTrack(uid);
        if(!record?.blob)return '';
        offlineMetaCache.set(uid,{lrc:record.lrc||'',cover:record.cover||''});
        applyOfflineMetadata(track,uid);
        const url=URL.createObjectURL(record.blob);
        rememberOfflineUrl(uid,url);
        return url;
      }catch(error){
        console.warn('offline audio unavailable',error);
        return '';
      }
    }

    function blobToDataUrl(blob){
      return new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(String(reader.result||''));
        reader.onerror=()=>reject(reader.error||new Error('image read failed'));
        reader.readAsDataURL(blob);
      });
    }

    // 封面源站不一定允许 CORS；先按 opaque 响应存进 Cache，离线时 <img> 仍能显示。
    async function cacheOpaqueCover(url){
      if(!url)return;
      try{
        const cache=await caches.open(OFFLINE_COVER_CACHE);
        if(await cache.match(url,{ignoreVary:true}))return;
        const response=await fetch(url,{mode:'no-cors',credentials:'omit',referrerPolicy:'no-referrer'});
        if(response&&(response.ok||response.type==='opaque'))await cache.put(url,response);
      }catch(error){
        console.warn('cover cache fallback failed',error);
      }
    }

    async function fetchCoverDataUrl(track){
      const raw=track?.cover||'';
      if(!raw)return '';
      // 原始 URL 是播放器 <img> 实际请求的地址，保证离线时能命中缓存。
      const opaquePromise=cacheOpaqueCover(raw);
      const sized=coverUrlFor(raw,300)||raw;
      let dataUrl='';
      try{
        const response=await fetchWithTimeout(sized,{mode:'cors',credentials:'omit',referrerPolicy:'no-referrer'},12000);
        if(!response.ok)throw new Error(`cover ${response.status}`);
        const blob=await response.blob();
        if(blob.size)dataUrl=await blobToDataUrl(blob);
      }catch(error){
        console.warn('cover download skipped',error);
      }
      await opaquePromise.catch(()=>{});
      return dataUrl;
    }

    function dropOfflineTrack(uid){
      const key=String(uid);
      offlineUids.delete(key);
      offlineMetaCache.delete(key);
      lostOfflineIndex.delete(key);
      forgetOfflineLibrary(key);
      const url=offlineUrlCache.get(key);
      if(url){
        offlineUrlCache.delete(key);
        URL.revokeObjectURL(url);
      }
      openOfflineDb().then(db=>{
        db.transaction(OFFLINE_STORE,'readwrite').objectStore(OFFLINE_STORE).delete(key);
      }).catch(()=>{});
      refreshOfflineMarks();
    }

    function updateDownloadButtonState(){
      const btn=dom.downloadBtn;
      if(!btn)return;
      const track=state.currentTrack;
      const downloaded=Boolean(track&&(track.localAudio||offlineUidFor(track)));
      btn.classList.toggle('is-downloaded',downloaded);
      const label=downloaded
        ?bilingual('已下载，无需重复下载','Already downloaded')
        :t('downloadTitle');
      btn.title=label;
      btn.setAttribute('aria-label',label);
    }

    function updateOfflineMarks(){
      document.querySelectorAll('.track-item[data-track-uid]').forEach(row=>{
        const uid=row.dataset.trackUid;
        const track=state.trackMap.get(uid);
        const downloaded=Boolean(track?.localAudio)||Boolean(offlineUidFor(track))||hasOfflineTrack(uid);
        let mark=row.querySelector('.offline-mark');
        if(!downloaded){
          if(mark)mark.remove();
          return;
        }
        if(!mark){
          const sub=row.querySelector('.track-meta-sub');
          if(!sub)return;
          mark=document.createElement('span');
          mark.className='offline-mark';
          sub.appendChild(mark);
        }
        mark.textContent=bilingual('已下载','Downloaded');
        mark.title=bilingual('已下载到本地，可离线播放','Downloaded — available offline');
      });
    }

    function refreshOfflineMarks(){
      updateOfflineMarks();
      updateDownloadButtonState();
    }

    function updateQueueAddButtonLabel(){
      if(!dom.queueAddCurrentBtn)return;
      const label=bilingual('加入播放列表','Add to queue');
      dom.queueAddCurrentBtn.title=label;
      dom.queueAddCurrentBtn.setAttribute('aria-label',label);
    }

    function filenameFromContentDisposition(value){
      const encoded=/filename\*=UTF-8''([^;]+)/i.exec(value||'');
      if(encoded){
        try{return decodeURIComponent(encoded[1]);}catch(e){}
      }
      const plain=/filename="?([^";]+)"?/i.exec(value||'');
      return plain?plain[1].trim():'';
    }

    function saveBlobToFile(blob,filename){
      const url=URL.createObjectURL(blob);
      const anchor=document.createElement('a');
      anchor.href=url;
      anchor.download=filename;
      anchor.rel='noopener';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(()=>URL.revokeObjectURL(url),4000);
    }

    // 下载进度文案可能持续较久，给 toast 一个足够长的自动隐藏时间。
    const DOWNLOAD_TOAST_MS=10*60*1000;

    async function readAudioBlob(response,onProgress){
      const total=Number(response.headers.get('content-length'))||0;
      if(!response.body||typeof response.body.getReader!=='function')return response.blob();
      const reader=response.body.getReader();
      const chunks=[];
      let received=0;
      while(true){
        const {done,value}=await reader.read();
        if(done)break;
        if(value){
          chunks.push(value);
          received+=value.byteLength;
          onProgress(received,total);
        }
      }
      return new Blob(chunks,{type:response.headers.get('content-type')||'audio/mpeg'});
    }

    function downloadTrackTitle(track){
      return track?.title||bilingual('未知歌曲','Unknown song');
    }

    // 缓存被系统清掉或 blob 损坏时：提示并按需自动重新下载。
    function handleOfflineCacheLost(track){
      if(!track?.uid)return;
      const key=String(track.uid);
      if(promptedLostUids.has(key))return;
      promptedLostUids.add(key);
      lostOfflineIndex.delete(key);
      if(isOfflinePageVisible())renderOfflineManager();
      if(track.source==='local'){
        showToast(bilingual('本地文件缓存已失效，请重新导入','Local file cache was cleared — re-import it'),4500);
        return;
      }
      if(state.isAuthenticated&&navigator.onLine){
        showToast(bilingual('本地缓存已失效，正在重新下载…','Local cache was cleared — re-downloading…'),4000);
        downloadTrack(track,{auto:true}).catch(()=>{});
      }else{
        showToast(bilingual('本地缓存已失效，已切换在线播放','Local cache was cleared — using streaming'),4000);
      }
    }

    // 配额由服务端按 账号 + 平台 + 北京时间自然日 校验，前端只负责提示结果。
    async function downloadTrack(track,{auto=false}={}){
      if(!track?.uid)return false;
      const key=String(track.uid);
      if(downloadingUids.has(key))return false;
      if(!state.isAuthenticated){
        if(auto)return false;
        showToast(bilingual('未登录，无法进行该操作','Log in to use this feature'));
        openLoginModal();
        return false;
      }
      if(track.localAudio||offlineUidFor(track)){
        if(!auto){
          showToast(bilingual(
            `《${downloadTrackTitle(track)}》已下载，无需重复下载`,
            `“${downloadTrackTitle(track)}” is already downloaded`
          ));
        }
        return false;
      }
      downloadingUids.add(key);
      const isCurrent=state.currentTrack?.uid===key;
      if(isCurrent&&dom.downloadBtn)dom.downloadBtn.disabled=true;
      const title=downloadTrackTitle(track);
      const downloadingText=(percent)=>percent==null
        ?bilingual(`正在下载《${title}》…`,`Downloading “${title}”…`)
        :bilingual(`正在下载《${title}》 ${percent}%`,`Downloading “${title}” ${percent}%`);
      // 自动补下载时保留刚才的“缓存已失效”提示，不立刻覆盖。
      if(!auto)showToast(downloadingText(null),DOWNLOAD_TOAST_MS);
      let lastPercent=-1;
      try{
        // 封面、歌词与音频一起下载：离线播放时不再依赖接口。
        if(!track.audioUrl||!track.detailsLoaded||(!track.lrc&&track.lrcUrl)){
          try{await ensureTrackDetails(track,{silent:true});}catch(error){console.warn('download metadata unavailable',error);}
        }
        if(!track.audioUrl){showToast(t('toastPlayError'));return false;}
        const coverPromise=fetchCoverDataUrl(track);
        const url=new URL(track.audioUrl,window.location.href);
        url.searchParams.set('download','1');
        url.searchParams.set(
          'download_name',
          [track.artist,track.title].filter(Boolean).join(' - ')||'halo-music'
        );
        const response=await fetch(url.href,{credentials:'same-origin',cache:'no-store'});
        const contentType=(response.headers.get('content-type')||'').toLowerCase();
        if(!response.ok||contentType.includes('application/json')){
          const payload=await response.json().catch(()=>({}));
          if(response.status===401){
            showToast(bilingual('未登录，无法进行该操作','Log in to use this feature'));
            openLoginModal();
          }else if(response.status===429){
            showToast(payload.error||t('toastDownloadQuota'));
          }else{
            showToast(payload.error||t('toastDownloadError'));
          }
          return false;
        }
        const blob=await readAudioBlob(response,(received,total)=>{
          if(!total)return;
          const percent=Math.min(99,Math.floor(received/total*100));
          if(percent===lastPercent)return;
          lastPercent=percent;
          showToast(downloadingText(percent),DOWNLOAD_TOAST_MS);
        });
        const filename=filenameFromContentDisposition(response.headers.get('content-disposition'))||'halo-music.mp3';
        // 自动补下载只写离线缓存，避免在后台触发一次文件下载。
        if(!auto)saveBlobToFile(blob,filename);
        let cached=false;
        try{
          const cover=await coverPromise;
          await putOfflineTrack(track,blob,{lrc:track.lrc||'',cover});
          cached=true;
        }catch(error){
          console.warn('offline cache failed',error);
        }
        refreshOfflineMarks();
        if(isOfflinePageVisible())renderOfflineManager();
        showToast(cached
          ?bilingual(`《${title}》下载完成`,`“${title}” downloaded`)
          :bilingual(`《${title}》已保存，但离线缓存失败`,`“${title}” saved, but offline caching failed`),3200);
        return cached;
      }catch(error){
        console.warn('Download failed',error);
        showToast(t('toastDownloadError'));
        return false;
      }finally{
        downloadingUids.delete(key);
        if(isCurrent&&dom.downloadBtn)dom.downloadBtn.disabled=false;
      }
    }

    function downloadCurrentTrack(){
      const track=state.currentTrack;
      if(!track){showToast(t('toastNoCurrentTrack'));return;}
      downloadTrack(track);
    }

    // ===================== 本地歌曲导入 / 下载管理 =====================

    function formatBytes(bytes){
      const value=Number(bytes)||0;
      if(value<1024)return `${value} B`;
      if(value<1024*1024)return `${(value/1024).toFixed(1)} KB`;
      if(value<1024*1024*1024)return `${(value/1024/1024).toFixed(1)} MB`;
      return `${(value/1024/1024/1024).toFixed(2)} GB`;
    }

    function parseLocalFileName(name){
      const base=String(name||'').replace(/\.[^.]+$/,'').trim()||bilingual('本地歌曲','Local song');
      const parts=base.split(/\s+-\s+/);
      if(parts.length>=2&&parts[0].trim()&&parts.slice(1).join(' - ').trim()){
        return {artist:parts[0].trim(),title:parts.slice(1).join(' - ').trim()};
      }
      return {artist:'',title:base};
    }

    function normalizeLocalName(value){
      return toSimplifiedChars(value).toLowerCase().replace(/[\\/:*?"<>|]/g,'').replace(/\s+/g,' ').trim();
    }

    function findLocalMatch(meta){
      const target=normalizeLocalName(`${meta.artist} - ${meta.title}`);
      const title=normalizeLocalName(meta.title);
      let fallback=null;
      for(const track of state.trackMap.values()){
        if(!track?.uid||!track.title)continue;
        const full=normalizeLocalName(`${track.artist||''} - ${track.title}`);
        if(full===target)return track;
        if(title&&normalizeLocalName(track.title)===title)fallback=fallback||track;
      }
      return fallback;
    }

    function localFileUid(name,size){
      const text=`${name}:${size}`;
      let hash=0;
      for(let i=0;i<text.length;i++)hash=(hash*31+text.charCodeAt(i))|0;
      return `local-${Math.abs(hash).toString(36)}-${size}`;
    }

    // 从“文件”里导入之前下载的音频（缓存被清掉后可以这样恢复）。
    async function importLocalAudioFiles(files){
      const list=Array.from(files||[]).filter(file=>file&&file.size>0);
      if(!list.length)return;
      let imported=0;
      for(let i=0;i<list.length;i++){
        const file=list[i];
        showToast(bilingual(`正在导入 ${i+1}/${list.length}…`,`Importing ${i+1}/${list.length}…`),30000);
        try{
          const meta=parseLocalFileName(file.name);
          const blob=file.slice(0,file.size,file.type||'audio/mpeg');
          const matched=findLocalMatch(meta);
          let target=matched;
          if(!target){
            const uid=localFileUid(file.name,file.size);
            target={
              uid,
              source:'local',
              title:meta.title,
              artist:meta.artist,
              album:'',
              cover:null,
              audioUrl:null,
              audioCandidates:[],
              lrc:null,
              lrcUrl:null,
              detailsLoaded:true,
              quality:null,
              qualityLabel:null
            };
            state.trackMap.set(uid,target);
            if(!state.playQueue.some(item=>item.uid===uid)){
              state.playQueue.push(target);
              savePlayQueueToStorage();
            }
          }
          await putOfflineTrack(target,blob,{lrc:target.lrc||''});
          imported++;
        }catch(error){
          console.warn('import local audio failed',file?.name,error);
        }
      }
      refreshOfflineMarks();
      renderPlaylistList();
      if(isOfflinePageVisible())renderOfflineManager();
      showToast(imported
        ?bilingual(`已导入 ${imported} 首本地歌曲`,`Imported ${imported} local song(s)`)
        :bilingual('没有可导入的音频文件','No audio files imported'));
    }

    function isOfflinePageVisible(){
      return document.querySelector('.playlist-tab.active')?.dataset.tab==='offline';
    }

    function openOfflinePage(){
      document.querySelector('.playlist-tab[data-tab="offline"]')?.click();
    }

    function buildOfflineRow(track,{uid,size=0,savedAt=0,lost=false,index=0}={}){
      // 和收藏/歌单共用 .track-item 结构，离线列表保持同一套视觉语言。
      const row=document.createElement('div');
      row.className='track-item ripple-target'+(lost?' is-lost':'');
      row.dataset.trackUid=String(uid||'');
      if(!lost&&state.currentTrack&&String(state.currentTrack.uid)===String(uid))row.classList.add('playing');

      const indexEl=document.createElement('div');
      indexEl.className='track-index';
      indexEl.textContent=index||'';

      const meta=document.createElement('div');
      meta.className='track-meta-main';
      const title=document.createElement('div');
      title.className='track-meta-title';
      title.textContent=track?.title||String(uid||'');
      const sub=document.createElement('div');
      sub.className='track-meta-sub';
      if(track?.artist){
        const artist=document.createElement('span');
        artist.textContent=track.artist;
        sub.appendChild(artist);
      }
      if(lost){
        const lostText=document.createElement('span');
        lostText.textContent=track?.source==='local'
          ?bilingual('缓存失效，请重新导入','Cache missing — re-import')
          :bilingual('缓存失效','Cache missing');
        sub.appendChild(lostText);
      }else{
        const bits=[];
        if(size)bits.push(formatBytes(size));
        if(savedAt)bits.push(new Date(savedAt).toLocaleDateString());
        if(bits.length){
          const info=document.createElement('span');
          info.textContent=bits.join(' · ');
          sub.appendChild(info);
        }
        const mark=document.createElement('span');
        mark.className='offline-mark';
        mark.textContent=bilingual('已下载','Downloaded');
        sub.appendChild(mark);
      }
      meta.append(title,sub);

      const actions=document.createElement('div');
      actions.className='track-actions';
      if(lost){
        // 本地导入的文件没有在线音源，只能重新选文件；在线歌曲可以直接补下载。
        if(track&&track.source!=='local'){
          const retry=document.createElement('button');
          retry.type='button';
          retry.className='btn btn-secondary btn-icon ripple-target';
          retry.innerHTML=ICONS.retry;
          retry.title=bilingual('重新下载','Re-download');
          retry.setAttribute('aria-label',retry.title);
          retry.addEventListener('click',async event=>{
            event.stopPropagation();
            const ok=await downloadTrack(track);
            if(ok)await renderOfflineManager();
          });
          actions.appendChild(retry);
        }
        const remove=document.createElement('button');
        remove.type='button';
        remove.className='btn btn-ghost btn-icon ripple-target';
        remove.innerHTML=ICONS.remove;
        remove.title=bilingual('移除记录','Remove');
        remove.setAttribute('aria-label',remove.title);
        remove.addEventListener('click',async event=>{
          event.stopPropagation();
          forgetOfflineLibrary(uid);
          lostOfflineIndex.delete(String(uid));
          await renderOfflineManager();
        });
        actions.appendChild(remove);
      }else{
        const play=document.createElement('button');
        play.type='button';
        play.className='btn btn-secondary btn-icon ripple-target';
        play.dataset.playToggle='1';
        play.innerHTML=playIcon(state.currentTrack?.uid===uid&&state.isPlaying);
        play.title=bilingual('播放','Play');
        play.setAttribute('aria-label',play.title);
        play.addEventListener('click',event=>{
          event.stopPropagation();
          if(!track)return;
          if(isCurrentPlaying(track)){dom.audio.pause();return;}
          if(!state.playQueue.some(item=>item.uid===track.uid)){
            state.playQueue.push(track);
            savePlayQueueToStorage();
          }
          playTrack(track,{type:'queue',index:state.playQueue.length-1,playlistId:null});
        });
        const remove=document.createElement('button');
        remove.type='button';
        remove.className='btn btn-ghost btn-icon ripple-target';
        remove.innerHTML=ICONS.remove;
        remove.title=bilingual('删除本地下载','Delete download');
        remove.setAttribute('aria-label',remove.title);
        remove.addEventListener('click',async event=>{
          event.stopPropagation();
          dropOfflineTrack(uid);
          showToast(bilingual('已删除本地下载','Download removed'));
          await renderOfflineManager();
        });
        actions.append(play,remove);
      }
      row.append(indexEl,meta,actions);
      if(!lost)row.addEventListener('click',()=>actions.querySelector('button')?.click());
      return row;
    }

    async function renderOfflineManager(){
      if(!dom.offlineList)return;
      // 只用镜像里的元数据渲染，避免把 IndexedDB 里的音频 blob 整批读进内存。
      const items=readOfflineLibraryMirror();
      const records=[];
      const lost=[];
      items.forEach(item=>{
        if(offlineUids.has(String(item.uid)))records.push(item);
        else lost.push(item);
      });
      const total=records.reduce((sum,item)=>sum+(Number(item.size)||0),0);
      if(dom.offlineSummary){
        dom.offlineSummary.textContent=bilingual(
          `已下载 ${records.length} 首 · ${formatBytes(total)}${lost.length?` · ${lost.length} 首缓存失效`:''}`,
          `${records.length} downloaded · ${formatBytes(total)}${lost.length?` · ${lost.length} missing`:''}`
        );
      }
      dom.offlineList.replaceChildren();
      if(!records.length&&!lost.length){
        // 和收藏/歌单共用同一套空状态装饰。
        const empty=document.createElement('div');
        empty.className='library-empty-state';
        empty.setAttribute('role','status');
        const icon=document.createElement('div');
        icon.className='library-empty-icon';
        icon.setAttribute('aria-hidden','true');
        icon.innerHTML=ICONS.download;
        const copy=document.createElement('div');
        copy.className='library-empty-copy';
        const title=document.createElement('strong');
        title.textContent=bilingual('还没有离线歌曲','No offline songs yet');
        const description=document.createElement('span');
        description.textContent=bilingual('下载歌曲或导入本地音频，断网也能播放。','Download songs or import local audio to play offline.');
        copy.append(title,description);
        const action=document.createElement('button');
        action.type='button';
        action.className='btn library-empty-action ripple-target';
        action.textContent=bilingual('导入本地歌曲','Import local songs');
        action.addEventListener('click',()=>dom.offlineImportInput?.click());
        empty.append(icon,copy,action);
        dom.offlineList.appendChild(empty);
        return;
      }
      const sorted=records.slice().sort((a,b)=>(Number(b.savedAt)||0)-(Number(a.savedAt)||0));
      sorted.forEach((item,index)=>{
        dom.offlineList.appendChild(buildOfflineRow(mirrorTrack(item),{
          uid:String(item.uid),
          size:item.size,
          savedAt:item.savedAt,
          index:index+1
        }));
      });
      lost.forEach((item,index)=>{
        dom.offlineList.appendChild(buildOfflineRow(mirrorTrack(item),{
          uid:String(item.uid),
          lost:true,
          index:sorted.length+index+1
        }));
      });
    }

    // ===================== 歌词处理 =====================

    // parseLRC 已模块化至 ./js/lyrics.js

    function renderLyrics(){
      const wrap=dom.lyricsInner;
      wrap.innerHTML='';
      state.currentLyricIndex=-1;
      const track=state.currentTrack;
      const titleLine=document.createElement('div');
      titleLine.className='lyrics-title-line';
      if(track){
        titleLine.textContent=(track.title||'')+(track.artist?' - '+track.artist:'');
      }
      wrap.appendChild(titleLine);

      const arr=state.lyricLines;
      if(!arr.length){
        const empty=document.createElement('div');
        empty.className='lyrics-empty';
        const head=document.createElement('p');
        head.className='lyrics-empty-title';
        head.textContent=track?'这首歌暂时没有歌词':'还没有在播放的歌曲';
        const hint=document.createElement('p');
        hint.className='lyrics-empty-hint';
        hint.textContent=track?'先听旋律吧～':'搜索一首歌，开始播放';
        empty.appendChild(head);
        empty.appendChild(hint);
        wrap.appendChild(empty);
        updateMobileLyricWindow(-1);
        updatePipLyrics();
        pushNativeLyrics(true);
        return;
      }
      arr.forEach((ln,i)=>{
        const div=document.createElement('div');
        div.className='lyrics-line';
        div.dataset.index=i;
        div.setAttribute('role','button');
        div.tabIndex=0;
        div.textContent=ln.text;
        div.addEventListener('click',()=>seekToLyric(i));
        div.addEventListener('keydown',event=>{
          if(event.key==='Enter'||event.key===' '){event.preventDefault();seekToLyric(i);}
        });
        wrap.appendChild(div);
      });
      updateMobileLyricWindow(-1);
      updatePipLyrics();
      pushNativeLyrics(true);
    }

    function updateMobileLyricWindow(index){
      const rows=[...(dom.lyricsInner?.querySelectorAll('.lyrics-line')||[])];
      if(!rows.length)return;
      const isMobileLyrics=window.matchMedia('(max-width: 760px)').matches
        && document.body.dataset.mobileView==='lyrics';
      if(!isMobileLyrics){
        rows.forEach(row=>row.classList.remove('mobile-lyrics-visible','mobile-lyrics-current'));
        return;
      }
      const active=Number.isInteger(index)&&index>=0&&index<rows.length?index:0;
      // Show a window of lines around the active one so the lyrics read as a
      // passage instead of a single isolated line.
      rows.forEach((row,i)=>{
        row.classList.toggle('mobile-lyrics-visible',Math.abs(i-active)<=MOBILE_LYRIC_WINDOW);
        row.classList.toggle('mobile-lyrics-current',i===active);
      });
    }

    function seekToLyric(index){
      const line=state.lyricLines[index];
      if(!line||!dom.audio)return;
      const duration=Number.isFinite(dom.audio.duration)&&dom.audio.duration>0?dom.audio.duration:null;
      const target=duration===null?Math.max(0,line.time):Math.min(Math.max(0,line.time),duration);
      try{dom.audio.currentTime=target;}catch(error){return;}
      state.currentLyricIndex=-1;
      updateLyricsHighlight(target);
    }

    function updateLyricsHighlight(time){
      const lines=state.lyricLines; if(!lines.length)return;
      let idx=state.currentLyricIndex;
      if(idx<0||idx>=lines.length||time<lines[idx].time|| (idx+1<lines.length && time>=lines[idx+1].time)){
        idx=lines.findIndex((l,i)=>{
          const nxt=lines[i+1];
          if(!nxt)return time>=l.time-0.05;
          return time>=l.time-0.05 && time<nxt.time-0.05;
        });
      }
      if(idx<0||idx===state.currentLyricIndex)return;
      state.currentLyricIndex=idx;
      updateMobileLyricWindow(idx);
      updatePipLyrics();
      pushNativeLyrics(true);
      const wrap=dom.lyricsInner;
      wrap.querySelectorAll('.lyrics-line.active').forEach(el=>el.classList.remove('active'));
      const act=wrap.querySelector(`.lyrics-line[data-index="${idx}"]`);
      if(act){
        act.classList.add('active');
        const isMobile=window.matchMedia('(max-width: 760px)').matches&&document.body.dataset.mobileView==='lyrics';
        scrollLyricLineIntoView(dom.lyricsContainer,act,{isMobile});
      }
    }

    // ===================== 睡眠定时器 / 悬浮歌词 =====================

    // 倒计时最后 5 秒线性淡出音量，避免突然静音把人惊醒。
    const SLEEP_FADE_MS = 5000;
    const SLEEP_FADE_STEP_MS = 100;
    const sleepTimer = {
      mode:null,            // null | 'duration' | 'track'
      minutes:0,
      endsAt:0,
      totalMs:0,
      tickId:null,
      fadeId:null,
      fading:false,
      restoreVolume:null
    };
    let pipWindow = null;
    let nativeLyricsVisible = false;
    let lastNativeLyricsPush = 0;

    function formatSleepRemaining(ms){
      const total=Math.max(0,Math.ceil(ms/1000));
      const mm=String(Math.floor(total/60)).padStart(2,'0');
      const ss=String(total%60).padStart(2,'0');
      return `${mm}:${ss}`;
    }

    function sleepTimerActive(){
      return sleepTimer.mode==='duration'||sleepTimer.mode==='track';
    }

    function sleepTimerLabel(){
      if(sleepTimer.fading)return bilingual('正在淡出…','Fading out…');
      if(sleepTimer.mode==='track')return bilingual('播完本首后停止','Stops after this track');
      if(sleepTimer.mode==='duration'){
        const remaining=Math.max(0,sleepTimer.endsAt-Date.now());
        return bilingual(`剩余 ${formatSleepRemaining(remaining)}`,`${formatSleepRemaining(remaining)} left`);
      }
      return bilingual('睡眠定时器','Sleep timer');
    }

    function updateSleepTimerUI(){
      const active=sleepTimerActive();
      const summary=active?sleepTimerLabel():bilingual('未开启','Off');
      if(dom.sleepTimerStatus)dom.sleepTimerStatus.textContent=summary;
      dom.sleepTimerStatus?.classList.toggle('is-track',Boolean(active&&sleepTimer.mode==='track'));
      dom.sleepTimerStatusWrap?.classList.toggle('is-active',active);
      if(dom.sleepTimerEnd){
        if(active&&sleepTimer.mode==='duration'){
          const end=new Date(sleepTimer.endsAt);
          const hh=String(end.getHours()).padStart(2,'0');
          const mm=String(end.getMinutes()).padStart(2,'0');
          dom.sleepTimerEnd.hidden=false;
          dom.sleepTimerEnd.textContent=bilingual(`将在 ${hh}:${mm} 停止`,`Stops at ${hh}:${mm}`);
        }else{
          dom.sleepTimerEnd.hidden=true;
          dom.sleepTimerEnd.textContent='';
        }
      }
      if(dom.sleepTimerStatusWrap){
        if(active){
          const progress=sleepTimer.mode==='track'
            ?100
            :(sleepTimer.totalMs>0?Math.max(0,Math.min(100,(sleepTimer.endsAt-Date.now())/sleepTimer.totalMs*100)):0);
          dom.sleepTimerStatusWrap.style.setProperty('--sleep-progress',String(progress));
        }else{
          dom.sleepTimerStatusWrap.style.removeProperty('--sleep-progress');
        }
      }
      if(dom.sleepTimerCancel)dom.sleepTimerCancel.hidden=!active;
      const presets=[10,15,30,45,60];
      dom.sleepTimerOptions?.querySelectorAll('.sleep-timer-option').forEach(option=>{
        let isActive=false;
        if(option.dataset.mode==='track')isActive=sleepTimer.mode==='track';
        else if(option.hasAttribute('data-custom'))isActive=sleepTimer.mode==='duration'&&!presets.includes(sleepTimer.minutes);
        else isActive=sleepTimer.mode==='duration'&&Number(option.dataset.minutes)===sleepTimer.minutes;
        option.classList.toggle('is-active',isActive);
      });
    }

    function stopSleepFade(restoreVolume=true){
      if(sleepTimer.fadeId){clearInterval(sleepTimer.fadeId);sleepTimer.fadeId=null;}
      sleepTimer.fading=false;
      if(restoreVolume&&sleepTimer.restoreVolume!=null){
        dom.audio.volume=sleepTimer.restoreVolume;
      }
      sleepTimer.restoreVolume=null;
    }

    function disarmSleepTimer(){
      if(sleepTimer.tickId){clearInterval(sleepTimer.tickId);sleepTimer.tickId=null;}
      stopSleepFade(true);
      sleepTimer.mode=null;
      sleepTimer.minutes=0;
      sleepTimer.endsAt=0;
      sleepTimer.totalMs=0;
      updateSleepTimerUI();
    }

    function beginSleepFade(durationMs){
      if(sleepTimer.fading)return;
      // 已经处于暂停状态时没有可淡出的声音，直接收尾。
      if(!dom.audio.src||dom.audio.paused){
        disarmSleepTimer();
        showToast(bilingual('睡眠定时已结束','Sleep timer finished'));
        return;
      }
      sleepTimer.fading=true;
      sleepTimer.restoreVolume=dom.audio.volume;
      const baseVolume=sleepTimer.restoreVolume;
      const startedAt=Date.now();
      const fadeMs=Math.max(200,durationMs);
      sleepTimer.fadeId=setInterval(()=>{
        const progress=Math.min(1,(Date.now()-startedAt)/fadeMs);
        dom.audio.volume=baseVolume*(1-progress);
        if(progress<1)return;
        dom.audio.pause();
        stopSleepFade(true);
        disarmSleepTimer();
        showToast(bilingual('睡眠定时已结束，已暂停播放','Sleep timer finished — playback paused'));
      },SLEEP_FADE_STEP_MS);
    }

    function tickSleepTimer(){
      if(sleepTimer.mode!=='duration')return;
      const remaining=sleepTimer.endsAt-Date.now();
      // 最后 5 秒开始淡出，倒计时归零时刚好完全静音。
      if(remaining<=SLEEP_FADE_MS&&!sleepTimer.fading)beginSleepFade(Math.max(250,remaining));
      updateSleepTimerUI();
    }

    function startDurationSleepTimer(minutes){
      disarmSleepTimer();
      sleepTimer.mode='duration';
      sleepTimer.minutes=minutes;
      sleepTimer.totalMs=minutes*60000;
      sleepTimer.endsAt=Date.now()+sleepTimer.totalMs;
      sleepTimer.tickId=setInterval(tickSleepTimer,250);
      if(dom.sleepCustomForm)dom.sleepCustomForm.hidden=true;
      updateSleepTimerUI();
      showToast(bilingual(`已开启睡眠定时：${minutes} 分钟后停止播放`,`Sleep timer set: stops in ${minutes} min`));
    }

    function startTrackSleepTimer(){
      disarmSleepTimer();
      sleepTimer.mode='track';
      if(dom.sleepCustomForm)dom.sleepCustomForm.hidden=true;
      updateSleepTimerUI();
      showToast(bilingual('已开启睡眠定时：播完当前这首后停止','Sleep timer set: stops after this track'));
    }

    function cancelSleepTimer(){
      if(!sleepTimerActive()){updateSleepTimerUI();return;}
      disarmSleepTimer();
      if(dom.sleepCustomForm)dom.sleepCustomForm.hidden=true;
      showToast(bilingual('已关闭睡眠定时','Sleep timer off'));
    }

    // 'ended' 里调用：命中定时就停在这里，不再自动切歌。
    function consumeSleepTimerAtTrackEnd(){
      if(sleepTimer.mode==='track'){
        disarmSleepTimer();
        showToast(bilingual('睡眠定时：本首播完已停止播放','Sleep timer: stopped after this track'));
        return true;
      }
      if(sleepTimer.fading){
        dom.audio.pause();
        stopSleepFade(true);
        disarmSleepTimer();
        showToast(bilingual('睡眠定时已结束，已暂停播放','Sleep timer finished — playback paused'));
        return true;
      }
      return false;
    }

    // ---------- 悬浮歌词：Document Picture-in-Picture ----------

    const PIP_SETTINGS_KEY='halo-music-pip-settings-v1';
    const PIP_PRESETS=[
      {id:'aurora',label:'极光',en:'Aurora',accent:'#c8ee62'},
      {id:'ocean',label:'海浪',en:'Ocean',accent:'#63d8ee'},
      {id:'sunset',label:'日落',en:'Sunset',accent:'#ffa45c'},
      {id:'rose',label:'玫瑰',en:'Rose',accent:'#ff80ab'},
      {id:'violet',label:'暮紫',en:'Violet',accent:'#b6a1ff'}
    ];

    function loadPipSettings(){
      try{
        const raw=JSON.parse(localStorage.getItem(PIP_SETTINGS_KEY)||'{}')||{};
        const accent=typeof raw.accent==='string'&&/^#[0-9a-f]{6}$/i.test(raw.accent)?raw.accent:'#c8ee62';
        const size=['s','m','l'].includes(raw.size)?raw.size:'m';
        return {accent,size};
      }catch(error){
        return {accent:'#c8ee62',size:'m'};
      }
    }
    const pipSettings=loadPipSettings();

    function persistPipSettings(){
      try{localStorage.setItem(PIP_SETTINGS_KEY,JSON.stringify(pipSettings));}catch(error){}
    }

    // 悬浮窗是独立文档，样式必须自带，不能复用主页面那套布局。
    const PIP_LYRICS_STYLE = `
:root { color-scheme: dark; }
* { box-sizing: border-box; }
html, body { height: 100%; margin: 0; overflow: hidden; background: transparent; }
body {
  color: #f5f8ee;
  font-family: system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif;
  user-select: none;
}
.pip-root {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: 100%;
  padding: 13px 17px 18px;
}
.pip-bg {
  position: absolute;
  inset: -40px;
  background-image:
    radial-gradient(circle at 18% 0%, color-mix(in srgb, var(--pip-accent, #c8ee62) 55%, transparent), transparent 58%),
    linear-gradient(135deg, #26331f, #10150f);
  background-position: center;
  background-size: cover;
  filter: blur(42px) saturate(1.5) brightness(1.14);
  opacity: .96;
  transform: scale(1.12);
}
.pip-shade {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(180deg, rgba(6,9,7,.42), rgba(6,9,7,.16) 38%, rgba(6,9,7,.6)),
    radial-gradient(ellipse at 50% 130%, rgba(0,0,0,.5), transparent 62%);
}
.pip-top { position: relative; z-index: 1; display: flex; align-items: center; gap: 9px; min-width: 0; }
.pip-thumb {
  flex: 0 0 auto;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  object-fit: cover;
  background: rgba(255,255,255,.08);
  box-shadow: 0 4px 14px rgba(0,0,0,.45);
}
.pip-meta { display: flex; flex: 1; flex-direction: column; gap: 1px; min-width: 0; }
.pip-track {
  overflow: hidden;
  color: rgba(247,249,238,.92);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: -.01em;
  text-overflow: ellipsis;
  text-shadow: 0 1px 6px rgba(0,0,0,.5);
  white-space: nowrap;
}
.pip-artist {
  overflow: hidden;
  color: rgba(247,249,238,.55);
  font-size: 10px;
  text-overflow: ellipsis;
  text-shadow: 0 1px 6px rgba(0,0,0,.5);
  white-space: nowrap;
}
.pip-settings-toggle {
  display: grid;
  flex: 0 0 auto;
  place-items: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 1px solid rgba(255,255,255,.1);
  border-radius: 50%;
  background: rgba(255,255,255,.05);
  color: rgba(247,249,238,.55);
  cursor: pointer;
  transition: background .18s, color .18s, border-color .18s;
}
.pip-settings-toggle:hover {
  border-color: rgba(255,255,255,.24);
  background: rgba(255,255,255,.12);
  color: #fff;
}
.pip-settings-toggle svg { width: 14px; height: 14px; fill: currentColor; }
.pip-content {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin-top: auto;
  min-width: 0;
  padding-bottom: 10px;
}
.pip-current {
  display: -webkit-box;
  overflow: hidden;
  color: color-mix(in srgb, var(--pip-accent, #c8ee62) 78%, #ffffff 22%);
  font-size: 22px;
  font-weight: 700;
  line-height: 1.35;
  letter-spacing: -.01em;
  text-shadow:
    0 0 26px color-mix(in srgb, var(--pip-accent, #c8ee62) 42%, transparent),
    0 2px 10px rgba(0,0,0,.55);
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.pip-current.is-empty { font-size: 14px; font-weight: 500; color: rgba(247,249,238,.66); text-shadow: none; }
.pip-next {
  overflow: hidden;
  color: rgba(247,249,238,.42);
  font-size: 12.5px;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.pip-progress {
  position: absolute;
  right: 17px;
  bottom: 7px;
  left: 17px;
  height: 2px;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(255,255,255,.12);
}
.pip-progress span {
  display: block;
  width: 0;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, color-mix(in srgb, var(--pip-accent, #c8ee62) 55%, transparent), var(--pip-accent, #c8ee62));
  box-shadow: 0 0 10px color-mix(in srgb, var(--pip-accent, #c8ee62) 60%, transparent);
  transition: width .24s linear;
}
.pip-tools {
  position: absolute;
  top: 44px;
  right: 15px;
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border: 1px solid rgba(255,255,255,.12);
  border-radius: 999px;
  background: rgba(12,16,12,.9);
  box-shadow: 0 10px 26px rgba(0,0,0,.5);
  opacity: 0;
  pointer-events: none;
  transform: translateY(-5px);
  transition: opacity .16s ease, transform .16s ease;
  backdrop-filter: blur(14px);
}
.pip-tools.is-open { opacity: 1; pointer-events: auto; transform: none; }
.pip-swatches { display: flex; gap: 6px; }
.pip-swatch {
  width: 15px;
  height: 15px;
  padding: 0;
  border: 2px solid transparent;
  border-radius: 50%;
  background: var(--swatch);
  box-shadow: 0 0 0 1px rgba(255,255,255,.14);
  cursor: pointer;
}
.pip-swatch[aria-pressed="true"] {
  border-color: #fff;
  box-shadow: 0 0 0 1px rgba(255,255,255,.35), 0 0 12px var(--swatch);
}
.pip-color { width: 20px; height: 20px; padding: 0; border: 0; border-radius: 50%; background: none; cursor: pointer; }
.pip-color::-webkit-color-swatch-wrapper { padding: 0; }
.pip-color::-webkit-color-swatch { border: 2px dashed rgba(255,255,255,.45); border-radius: 50%; }
.pip-sizes { display: flex; align-items: center; gap: 1px; padding-left: 7px; border-left: 1px solid rgba(255,255,255,.14); }
.pip-size {
  padding: 0 3px;
  border: 0;
  background: none;
  color: rgba(255,255,255,.45);
  cursor: pointer;
  font-weight: 800;
  line-height: 1;
}
.pip-size:nth-child(1) { font-size: 9px; }
.pip-size:nth-child(2) { font-size: 11px; }
.pip-size:nth-child(3) { font-size: 13px; }
.pip-size[aria-pressed="true"] { color: var(--pip-accent, #c8ee62); }
html[data-pip-size="s"] .pip-current { font-size: 18px; }
html[data-pip-size="l"] .pip-current { font-size: 26px; }
    `;

    const PIP_BODY_HTML = `
<div class="pip-root">
  <div class="pip-bg" id="pip-bg"></div>
  <div class="pip-shade"></div>
  <div class="pip-top">
    <img id="pip-thumb" class="pip-thumb" alt="" hidden />
    <div class="pip-meta">
      <div id="halo-pip-track" class="pip-track"></div>
      <div id="halo-pip-artist" class="pip-artist"></div>
    </div>
    <button type="button" id="pip-settings-toggle" class="pip-settings-toggle" aria-expanded="false" aria-label="外观">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="9" r="2.2"/><circle cx="16" cy="9" r="2.2"/><circle cx="12" cy="16" r="2.2"/></svg>
    </button>
  </div>
  <div class="pip-tools" id="pip-tools">
    <div class="pip-swatches" id="pip-swatches"></div>
    <input type="color" id="pip-color" class="pip-color" aria-label="自定义颜色" />
    <div class="pip-sizes">
      <button type="button" class="pip-size" data-size="s" aria-label="小字号" aria-pressed="false">A</button>
      <button type="button" class="pip-size" data-size="m" aria-label="中字号" aria-pressed="true">A</button>
      <button type="button" class="pip-size" data-size="l" aria-label="大字号" aria-pressed="false">A</button>
    </div>
  </div>
  <div class="pip-content">
    <div id="halo-pip-current" class="pip-current"></div>
    <div id="halo-pip-next" class="pip-next"></div>
  </div>
  <div class="pip-progress"><span id="pip-progress-fill"></span></div>
</div>
    `;

    function nativeLyricsAvailable(){
      return typeof window.haloDesktop?.toggleFloatingLyrics==='function';
    }

    function floatingLyricsAvailable(){
      // Electron 桌面端用无边框透明窗口；网页端退回 Document PiP。
      if(nativeLyricsAvailable())return true;
      if(!(window.documentPictureInPicture?.requestWindow))return false;
      // Document PiP 目前只有桌面版 Chrome / Edge 支持，安卓和 iOS 直接不显示入口。
      if(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent||''))return false;
      return true;
    }

    function updateFloatingLyricsButton(){
      if(!dom.pipLyricsBtn)return;
      const open=nativeLyricsAvailable()?nativeLyricsVisible:Boolean(pipWindow&&!pipWindow.closed);
      dom.pipLyricsBtn.classList.toggle('is-active',open);
      const label=open?bilingual('关闭悬浮歌词','Close floating lyrics'):bilingual('悬浮歌词','Floating lyrics');
      dom.pipLyricsBtn.title=label;
      dom.pipLyricsBtn.setAttribute('aria-label',label);
    }

    function buildNativeLyricsState(){
      const track=state.currentTrack;
      const lines=state.lyricLines;
      const idx=Math.max(0,state.currentLyricIndex);
      const line=lines[idx];
      const fallback=track
        ?(lines.length?'':bilingual('这首歌暂时没有歌词','No lyrics for this song yet'))
        :bilingual('还没有在播放的歌曲','Nothing playing');
      return {
        track:track?.title||'',
        artist:track?.artist||'',
        cover:track?.offlineCover||track?.cover||'',
        current:line?line.text:fallback,
        next:lines[idx+1]?.text||'',
        progress:dom.audio.duration>0?Math.max(0,Math.min(1,dom.audio.currentTime/dom.audio.duration)):0,
        playing:Boolean(state.isPlaying)
      };
    }

    function pushNativeLyrics(force=false){
      if(!nativeLyricsAvailable()||!nativeLyricsVisible)return;
      const now=Date.now();
      if(!force&&now-lastNativeLyricsPush<350)return;
      lastNativeLyricsPush=now;
      try{window.haloDesktop.updateFloatingLyrics(buildNativeLyricsState());}catch(error){}
    }

    function applyPipSettings(){
      if(!pipWindow||pipWindow.closed)return;
      const doc=pipWindow.document;
      doc.documentElement.style.setProperty('--pip-accent',pipSettings.accent);
      doc.documentElement.dataset.pipSize=pipSettings.size;
      doc.querySelectorAll('.pip-swatch').forEach(button=>{
        button.setAttribute('aria-pressed',String(button.dataset.accent.toLowerCase()===pipSettings.accent.toLowerCase()));
        const preset=PIP_PRESETS.find(item=>item.accent.toLowerCase()===button.dataset.accent.toLowerCase());
        if(preset)button.title=bilingual(preset.label,preset.en);
      });
      doc.querySelectorAll('.pip-size').forEach(button=>{
        button.setAttribute('aria-pressed',String(button.dataset.size===pipSettings.size));
      });
      const colorInput=doc.getElementById('pip-color');
      if(colorInput&&colorInput.value.toLowerCase()!==pipSettings.accent.toLowerCase())colorInput.value=pipSettings.accent;
    }

    function bindPipTools(){
      if(!pipWindow||pipWindow.closed)return;
      const doc=pipWindow.document;
      const swatches=doc.getElementById('pip-swatches');
      if(!swatches)return;
      const toggle=doc.getElementById('pip-settings-toggle');
      const tools=doc.getElementById('pip-tools');
      if(toggle&&tools){
        toggle.title=bilingual('外观设置','Appearance');
        toggle.setAttribute('aria-label',bilingual('外观设置','Appearance'));
        toggle.addEventListener('click',()=>{
          const open=tools.classList.toggle('is-open');
          toggle.setAttribute('aria-expanded',String(open));
        });
      }
      swatches.replaceChildren();
      PIP_PRESETS.forEach(preset=>{
        const button=doc.createElement('button');
        button.type='button';
        button.className='pip-swatch';
        button.dataset.accent=preset.accent;
        button.style.setProperty('--swatch',preset.accent);
        button.title=bilingual(preset.label,preset.en);
        button.setAttribute('aria-label',bilingual(preset.label,preset.en));
        button.addEventListener('click',()=>{
          pipSettings.accent=preset.accent;
          persistPipSettings();
          applyPipSettings();
        });
        swatches.appendChild(button);
      });
      const colorInput=doc.getElementById('pip-color');
      if(colorInput){
        colorInput.value=pipSettings.accent;
        colorInput.title=bilingual('自定义颜色','Custom color');
        colorInput.addEventListener('input',()=>{
          pipSettings.accent=colorInput.value;
          persistPipSettings();
          applyPipSettings();
        });
      }
      doc.querySelectorAll('.pip-size').forEach(button=>{
        button.addEventListener('click',()=>{
          pipSettings.size=button.dataset.size;
          persistPipSettings();
          applyPipSettings();
        });
      });
      applyPipSettings();
    }

    function updatePipLyrics(){
      if(!pipWindow||pipWindow.closed)return;
      const doc=pipWindow.document;
      const trackEl=doc.getElementById('halo-pip-track');
      const artistEl=doc.getElementById('halo-pip-artist');
      const currentEl=doc.getElementById('halo-pip-current');
      const nextEl=doc.getElementById('halo-pip-next');
      const thumb=doc.getElementById('pip-thumb');
      const bg=doc.getElementById('pip-bg');
      if(!trackEl||!currentEl||!nextEl)return;
      const track=state.currentTrack;
      if(!track){
        trackEl.textContent='HALO Music';
        if(artistEl)artistEl.textContent='';
        if(thumb){thumb.hidden=true;thumb.removeAttribute('src');}
        if(bg)bg.style.backgroundImage='';
        currentEl.classList.add('is-empty');
        currentEl.textContent=bilingual('还没有在播放的歌曲','Nothing playing');
        nextEl.textContent=bilingual('搜索一首歌，开始播放','Search for a song to start playing');
        return;
      }
      const cover=track.offlineCover||track.cover||'';
      if(thumb){
        if(cover){thumb.src=cover;thumb.hidden=false;}
        else{thumb.hidden=true;thumb.removeAttribute('src');}
      }
      if(bg)bg.style.backgroundImage=cover?`url("${String(cover).replace(/"/g,'%22')}")`:'';
      trackEl.textContent=track.title||track.artist||'HALO Music';
      if(artistEl)artistEl.textContent=track.artist||bilingual('未知歌手','Unknown artist');
      const lines=state.lyricLines;
      const idx=Math.max(0,state.currentLyricIndex);
      const line=lines[idx];
      currentEl.classList.toggle('is-empty',!line);
      currentEl.textContent=line?line.text:(lines.length?'♪':bilingual('这首歌暂时没有歌词','No lyrics for this song yet'));
      nextEl.textContent=lines[idx+1]?.text||'';
      try{pipWindow.document.title=[track.title,track.artist].filter(Boolean).join(' · ')||'HALO Music';}catch(error){}
    }

    function updatePipProgress(current,duration){
      if(!pipWindow||pipWindow.closed)return;
      const fill=pipWindow.document.getElementById('pip-progress-fill');
      if(!fill)return;
      const ratio=duration>0?Math.max(0,Math.min(1,current/duration)):0;
      fill.style.width=(ratio*100).toFixed(2)+'%';
    }

    async function openFloatingLyrics(){
      const win=await window.documentPictureInPicture.requestWindow({width:440,height:190});
      pipWindow=win;
      const doc=win.document;
      const style=doc.createElement('style');
      style.textContent=PIP_LYRICS_STYLE;
      doc.head.appendChild(style);
      doc.body.innerHTML=PIP_BODY_HTML;
      win.addEventListener('pagehide',()=>{
        if(pipWindow===win)pipWindow=null;
        updateFloatingLyricsButton();
      });
      bindPipTools();
      updatePipLyrics();
      updatePipProgress(dom.audio.currentTime||0,dom.audio.duration||0);
      updateFloatingLyricsButton();
    }

    async function toggleFloatingLyrics(){
      if(!floatingLyricsAvailable()){
        showToast(bilingual('当前浏览器不支持悬浮歌词，请使用桌面版 Chrome 或 Edge','Floating lyrics need desktop Chrome or Edge'));
        return;
      }
      if(nativeLyricsAvailable()){
        try{
          const visible=await window.haloDesktop.toggleFloatingLyrics(buildNativeLyricsState());
          nativeLyricsVisible=Boolean(visible);
          lastNativeLyricsPush=Date.now();
          updateFloatingLyricsButton();
        }catch(error){
          console.warn('native lyrics failed',error);
          showToast(bilingual('悬浮歌词打开失败，请再试一次','Could not open floating lyrics. Try again.'));
        }
        return;
      }
      if(pipWindow&&!pipWindow.closed){
        try{pipWindow.close();}catch(error){}
        pipWindow=null;
        updateFloatingLyricsButton();
        return;
      }
      try{
        await openFloatingLyrics();
      }catch(error){
        console.warn('floating lyrics failed',error);
        try{pipWindow?.close();}catch(closeError){}
        pipWindow=null;
        updateFloatingLyricsButton();
        showToast(bilingual('悬浮歌词打开失败，请再试一次','Could not open floating lyrics. Try again.'));
      }
    }

    // ===================== 收藏 / 播放 =====================

    function isFavorite(track){
      if(!track)return false;
      return state.favorites.some(x=>x.uid===track.uid);
    }
    function updateMainFavButton(){
      const tr=state.currentTrack;
      const active=isFavorite(tr);
      dom.favBtn.classList.toggle('btn-fav-active',active);
    }

    function scrollCurrentTrackIntoView(){
      const uid=state.currentTrack?.uid;
      if(!uid)return;
      const targets=[
        {container:dom.playlistMain,list:dom.playlistList,selector:'.track-item'},
        {container:dom.searchMiniList,list:dom.searchMiniList,selector:'.search-mini-item'}
      ];
      targets.forEach(({container,list,selector})=>{
        if(!container||!list||container.clientHeight<=0)return;
        const item=[...list.querySelectorAll(selector)].find(row=>row.dataset.trackUid===uid);
        if(!item)return;
        const itemRect=item.getBoundingClientRect();
        const containerRect=container.getBoundingClientRect();
        const delta=itemRect.top-containerRect.top-(containerRect.height-itemRect.height)/2;
        container.scrollTo({
          top:Math.max(0,container.scrollTop+delta),
          behavior:'smooth'
        });
      });
    }

    function renderTrackMetaUI(track){
      if(!track)return;
      updateDownloadButtonState();
      dom.trackTitle.textContent=track.title||'';
      dom.trackArtist.textContent=track.artist||'';

      // 音乐源不再对外展示，只保留标题与歌手。
      dom.trackSourcePill.style.display='none';
      dom.trackSourcePill.className='source-pill';
      dom.trackSourcePill.innerHTML='';

      // 显示音质：LOSSLESS 或 320K（根据 qualityLabel）
      if (track.qualityLabel) {
        dom.trackQualityPill.style.display = 'inline-block';
        dom.trackQualityPill.textContent = track.qualityLabel;
      } else {
        dom.trackQualityPill.style.display = 'none';
      }

      const coverUrl=coverUrlFor(track.offlineCover||track.cover||'',600);
      dom.playerPanel?.style.setProperty('--np-cover',coverUrl?`url("${coverUrl}")`:'none');
      if(coverUrl){
        const reveal=()=>{
          dom.coverImg.style.display='block';
          dom.coverPlaceholder.style.display='none';
          requestAnimationFrame(()=>dom.coverImg.classList.add('cover-ready'));
        };
        if(dom.coverImg.getAttribute('src')!==coverUrl){
          dom.coverImg.classList.remove('cover-ready');
          dom.coverImg.onload=reveal;
          dom.coverImg.onerror=()=>{
            dom.coverImg.style.display='none';
            dom.coverPlaceholder.style.display='flex';
          };
          dom.coverImg.src=coverUrl;
        }else{
          reveal();
        }
        if(dom.coverImg.complete&&dom.coverImg.naturalWidth)reveal();
      }else{
        dom.coverImg.classList.remove('cover-ready');
        dom.coverImg.style.display='none';
        dom.coverPlaceholder.style.display='flex';
      }
      updatePlayerBar();
    }

    function updatePlayerBarProgress(current, duration){
      const cur=Number(current)||0;
      const fallbackDur=Number(state.currentTrack?.duration)||0;
      const rawDur=Number(duration);
      const dur=Number.isFinite(rawDur)&&rawDur>0?rawDur:fallbackDur;
      const ratio=dur>0?Math.min(1,Math.max(0,cur/dur)):0;
      const percent=(ratio*100).toFixed(2)+'%';
      if(dom.playerBarCurrent)dom.playerBarCurrent.textContent=formatTime(cur);
      if(dom.playerBarTotal)dom.playerBarTotal.textContent=formatTime(dur);
      if(dom.playerBarSeekFill)dom.playerBarSeekFill.style.width=percent;
      if(dom.playerBarProgressFill)dom.playerBarProgressFill.style.width=percent;
    }

    function updatePlayerBar(){
      const track=state.currentTrack;
      const hasTrack=Boolean(track);
      if(dom.playerBarTitle)dom.playerBarTitle.textContent=hasTrack?(track.title||'未知歌曲'):'未在播放';
      if(dom.playerBarArtist)dom.playerBarArtist.textContent=hasTrack?(track.artist||''):'选择一首歌开始';
      if(dom.playerBarFav)dom.playerBarFav.classList.toggle('is-active',hasTrack&&isFavorite(track));
      setPlayIcon(dom.playerBarToggle,Boolean(state.isPlaying));
      const mode=state.playMode;
      dom.playerBarShuffle?.classList.toggle('is-active',mode==='shuffle');
      dom.playerBarRepeat?.classList.toggle('is-active',mode==='single');
      if(dom.playerBarVolume)dom.playerBarVolume.value=String(dom.audio?.volume??0.8);
      if(dom.playerBarCover){
        const coverUrl=hasTrack?coverUrlFor(track.offlineCover||track.cover||'',120):'';
        if(coverUrl){
          if(dom.playerBarCover.getAttribute('src')!==coverUrl){
            dom.playerBarCover.classList.remove('is-ready');
            dom.playerBarCover.onload=()=>dom.playerBarCover.classList.add('is-ready');
            dom.playerBarCover.onerror=()=>{
              dom.playerBarCover.classList.remove('is-ready');
              dom.playerBarCover.removeAttribute('src');
            };
            dom.playerBarCover.src=coverUrl;
          }
          if(dom.playerBarCover.complete)dom.playerBarCover.classList.add('is-ready');
        }else{
          dom.playerBarCover.classList.remove('is-ready');
          dom.playerBarCover.removeAttribute('src');
        }
      }
      updatePlayerBarProgress(dom.audio?.currentTime,dom.audio?.duration);
    }

    function syncActiveTrackRows(){
      updatePlayMarks();
      const uid=state.currentTrack?.uid||'';
      document.querySelectorAll('.track-item[data-track-uid], .search-mini-item[data-track-uid]').forEach(row=>{
        row.classList.toggle('playing',Boolean(uid&&row.dataset.trackUid===uid));
      });
    }

    // 统一把「正在播放」状态同步到播放器 UI、列表标记、MediaSession 与原生通知栏。
    function syncAudioPlayingUI(){
      playbackHandoff=false;
      pendingResumeOnVisible=false;
      state.isPlaying=true;
      playerFSM.transition(PlayerEvent.PLAY);
      updateDesktopPlaybackVisual();
      updatePlayMarks();
      setPlayIcon(dom.playBtn,true);
      dom.playerStatus.textContent=t('playerStatusPlaying');
      updateMediaSession(state.currentTrack);
      pushNativeLyrics(true);
      pushNativePlaybackState(true);
    }

    // 播放被打断时统一切回暂停态：后台起播失败不能留下“界面在播、实际无声”的假状态。
    function markPlaybackInterrupted(){
      state.isPlaying=false;
      updateDesktopPlaybackVisual();
      updatePlayMarks();
      setPlayIcon(dom.playBtn,false);
      dom.playerStatus.textContent=t('playerStatusPaused');
      audioLevel=0;
      updateMediaSession(state.currentTrack);
      pushNativePlaybackState(true);
    }

    // 后台（尤其是 Android WebView）里 play() 可能永远不 settle：系统会把隐藏页面的
    // 媒体资源加载降级挂起，既没有 error 也没有 ended，表现为时间轴不动、也没有声音。
    // 超时后仅在确实卡住或后台时强制 load() 重试；前台仍在持续缓冲时不打断连接。
    const PLAYBACK_START_TIMEOUT_MS=6000;
    function waitForAudioStart(pendingPlay,attempt=0){
      const audio=dom.audio;
      const readyAndPlaying=()=>!audio.paused&&!audio.ended&&audio.readyState>=2;
      if(readyAndPlaying())return Promise.resolve();
      return new Promise((resolve,reject)=>{
        let settled=false;
        const timer=setTimeout(()=>{
          if(settled)return;
          settled=true;
          if(readyAndPlaying()){resolve();return;}
          const activelyLoading=!document.hidden&&audio.networkState===HTMLMediaElement.NETWORK_LOADING;
          if(activelyLoading&&attempt<2){
            waitForAudioStart(pendingPlay,attempt+1).then(resolve,reject);
            return;
          }
          if(attempt>=2||(!activelyLoading&&attempt>=1)){
            const error=new Error('playback start timed out');
            error.name='PlaybackStartTimeout';
            reject(error);
            return;
          }
          try{
            playbackHandoff=true;
            audio.load();
            waitForAudioStart(audio.play(),attempt+1).then(resolve,reject);
          }catch(error){
            playbackHandoff=false;
            reject(error);
          }
        },PLAYBACK_START_TIMEOUT_MS);
        Promise.resolve(pendingPlay).then(()=>{
          if(settled)return;
          settled=true;
          clearTimeout(timer);
          resolve();
        },error=>{
          if(settled)return;
          settled=true;
          clearTimeout(timer);
          reject(error);
        });
      });
    }

    async function playTrack(track,context,options={}){
      if(!track)return;
      // 之前检测到试听片段的歌，直接播记住的完整版。
      if(track.source==='netease'&&!options.detailsReady){
        const swapped=lookupPreviewSwap(track.uid);
        if(swapped&&swapped.uid!==track.uid){
          swapped.cover=swapped.cover||track.cover||null;
          return playTrack(swapped,context,options);
        }
      }
      if(!requirePlayback())return;
      // 自动切歌时不能先 pause：iOS 一旦在后台停掉音频会话，后续 play() 会被系统拒绝。
      const continuous=Boolean(options.continuePlayback);
      const requestToken=++playbackRequestToken;
      if(continuous){
        playbackHandoff=true;
      }else{
        playbackHandoff=false;
        dom.audio.pause();
        state.isPlaying=false;
        updateDesktopPlaybackVisual();
      }

      const mustStartSynchronously=continuous&&(isIOSDevice()||isAndroidWebView());

      // 若页面刚启动、离线索引仍在加载，非移动端后台自动切歌时先等索引就绪，
      // 避免刚打开页面就点播已下载歌曲时误判为未下载而走线上流。
      if(!mustStartSynchronously&&!offlineIndexLoaded&&offlineIndexPromise){
        await offlineIndexPromise.catch(()=>{});
        if(requestToken!==playbackRequestToken)return;
      }

      // 优先使用本地离线缓存 / 桌面端下载目录文件：
      // 只有移动端自动切歌需要保持在 ended 同一轮同步任务里调用 play()，
      // 其余场景（手动点播、桌面端等）必须先从 IndexedDB / 本地目录取缓存，不能用在线地址抢跑。
      let offlineUid=offlineUidFor(track);
      let offlineUrl=offlineUid?(offlineUrlCache.get(offlineUid)||''):'';
      if(offlineUrl&&offlineUid)applyOfflineMetadata(track,offlineUid);

      if(!offlineUrl&&!track.localAudio&&!mustStartSynchronously){
        if(offlineUid){
          offlineUrl=await ensureOfflineUrl(track);
          if(requestToken!==playbackRequestToken)return;
          if(!offlineUrl){
            dropOfflineTrack(offlineUid);
            handleOfflineCacheLost(track);
            offlineUid='';
          }
        }
        // 桌面端：下载目录里已有同名文件就直接读文件播放，不再走在线音源。
        if(!offlineUrl&&window.haloDesktop?.findLocalTrack){
          await resolveLocalAudio(track);
          if(requestToken!==playbackRequestToken)return;
        }
      }

      if(!offlineUrl&&!track.localAudio&&!offlineUid&&lostOfflineIndex.has(String(track.uid))){
        handleOfflineCacheLost(track);
      }

      if(!offlineUrl&&!track.localAudio)primeTrackAudioUrl(track);

      // 已预取好的下一首 blob 优先：后台切歌不能现拉网络流，否则 iOS 会在
      // 2 秒内把音频会话降级，表现为进度条在走但没有声音。
      const readyPreload=(!offlineUrl&&!track.localAudio)?peekPreloadedAudio(track):'';
      if(readyPreload){
        releaseActivePlaybackBlob();
        activePlaybackBlobUrl=readyPreload;
      }

      const immediateUrl=offlineUrl||track.localAudio||readyPreload||track.audioUrl||'';
      if(!immediateUrl){
        if(!offlineUrl&&offlineUid){
          offlineUrl=await ensureOfflineUrl(track);
          if(requestToken!==playbackRequestToken)return;
          if(!offlineUrl){
            dropOfflineTrack(offlineUid);
            handleOfflineCacheLost(track);
            offlineUid='';
          }
        }
        // 桌面端：下载目录里已有同名文件就直接读文件播放，不再走在线音源。
        if(!offlineUrl&&!track.localAudio&&window.haloDesktop?.findLocalTrack){
          await resolveLocalAudio(track);
          if(requestToken!==playbackRequestToken)return;
        }
        if(offlineUid&&offlineUrl)applyOfflineMetadata(track,offlineUid);
        if(!offlineUrl&&!track.localAudio)primeTrackAudioUrl(track);
      }else if(!offlineUrl&&!track.localAudio&&offlineUid){
        // 仅移动端自动切歌且 offlineUrlCache 尚未命中时会走到这里：
        // 不阻塞同步起播，后台校验离线副本是否仍存在即可。
        readOfflineTrack(offlineUid).then(record=>{
          if(!record?.blob){
            dropOfflineTrack(offlineUid);
            handleOfflineCacheLost(track);
          }
        }).catch(error=>console.warn('offline record check failed',error));
      }

      state.currentTrack=track;
      document.body.classList.add('has-track');
      state.playContext=context||state.playContext;
      syncActiveTrackRows();
      scrollCurrentTrackIntoView();

      const applyUI=()=>renderTrackMetaUI(track);

      dom.playerStatus.textContent=t('playerStatusLoading');
      applyUI();

      state.lyricLines = track.lrc ? parseLRC(track.lrc) : [];
      renderLyrics();
      updateMainFavButton();

      const playbackUrl=offlineUrl||track.localAudio||readyPreload||track.audioUrl||'';
      const earlyAudioUrl=playbackUrl;
      let earlyPlayback=null;
      if(earlyAudioUrl){
        try{
          playerFSM.transition(PlayerEvent.LOAD);
          dom.audio.autoplay=true;
          dom.audio.src=earlyAudioUrl;
          audioAnalyser.attach(earlyAudioUrl, dom.audio);
          earlyPlayback=dom.audio.play();
        }catch(error){
          earlyPlayback=Promise.reject(error);
          playbackHandoff=false;
        }
      }

      try{
        const usingLocalSource=Boolean(offlineUrl||track.localAudio);
        const needsMetadata=usingLocalSource
          ? (track.source!=='local'&&navigator.onLine&&(!track.lrc||(!track.offlineCover&&!track.cover)))
          : !options.detailsReady;
        if(!playbackUrl){
          // 没有音源地址时只能等详情解析，这是唯一无法同步起播的情况。
          await ensureTrackDetails(track);
          if(requestToken!==playbackRequestToken)return;
          applyUI();
          state.lyricLines = track.lrc ? parseLRC(track.lrc) : [];
          renderLyrics();
        }else if(needsMetadata){
          // 已经起播：歌词/封面在后台补，别让详情请求挡在切歌路径上。
          ensureTrackDetails(track).then(()=>{
            if(requestToken!==playbackRequestToken)return;
            applyUI();
            state.lyricLines = track.lrc ? parseLRC(track.lrc) : [];
            renderLyrics();
          }).catch(()=>{});
        }
        const resolvedUrl=offlineUrl||track.localAudio||track.audioUrl;
        if(!resolvedUrl){
          playbackHandoff=false;
          showToast(t('toastPlayError'));
          dom.playerStatus.textContent=t('playerStatusIdle');
          return;
        }

        if(earlyPlayback&&(earlyAudioUrl===resolvedUrl||earlyAudioUrl===readyPreload)){
          await waitForAudioStart(earlyPlayback);
          if(requestToken!==playbackRequestToken)return;
          playbackHandoff=false;
          state.isPlaying=true;
          updateDesktopPlaybackVisual();
          setPlayIcon(dom.playBtn,true);
          dom.playerStatus.textContent=t('playerStatusPlaying');
          updateMediaSession(track);
          prepareUpcomingTrack();
        }else{
          audioCandidateIndex=Math.max(0,(track.audioCandidates||[]).indexOf(track.audioUrl));
          // 后台自动切歌不等整首音频预取，直接流式播放已解析的地址。
          const localUrl=offlineUrl||track.localAudio||'';
          const preloadedUrl=localUrl?'':await takePreloadedAudio(track,{wait:!continuous});
          if(requestToken!==playbackRequestToken)return;
          releaseActivePlaybackBlob();
          activePlaybackBlobUrl=preloadedUrl;
          playerFSM.transition(PlayerEvent.LOAD);
          dom.audio.autoplay=true;
          dom.audio.src=localUrl||preloadedUrl||track.audioUrl;
          audioAnalyser.attach(dom.audio.src, dom.audio);
          const playback=dom.audio.play();
          await waitForAudioStart(playback);
          if(requestToken!==playbackRequestToken)return;
          playbackHandoff=false;
          state.isPlaying=true;
          updateDesktopPlaybackVisual();
          setPlayIcon(dom.playBtn,true);
          dom.playerStatus.textContent=t('playerStatusPlaying');
          updateMediaSession(track);
          prepareUpcomingTrack();
        }
      }catch(e){
        if(requestToken!==playbackRequestToken)return;
        playbackHandoff=false;
        if(!dom.audio.paused&&!dom.audio.ended&&dom.audio.readyState>=2){
          syncAudioPlayingUI();
          prepareUpcomingTrack();
        }else if(e?.name==='PlaybackStartTimeout'){
          // 后台媒体加载被系统挂起：保留当前歌，等回前台或原生心跳再补播，别当成音源失效连跳。
          pendingResumeOnVisible=true;
          markPlaybackInterrupted();
        }else if(e?.name==='NotAllowedError'){
          // iOS 后台拒绝自动起播：保留当前歌，回前台再补播，不要当成音源失效连跳。
          pendingResumeOnVisible=true;
          markPlaybackInterrupted();
        }else if(e?.name==='AbortError'){
          // 起播还没完成就被暂停/换源：保持暂停即可，不要当成音源失效连跳。
          markPlaybackInterrupted();
        }else{
          console.error(e);
          handleTerminalPlayFailure(track._neteaseFallbackError?t('toastNeteaseFallbackError'):undefined);
        }
      }

      syncActiveTrackRows();
      scrollCurrentTrackIntoView();
    }

    function getActiveList(){
      const tp=state.playContext.type;
      if(tp==='results'||tp==='queue'){
        return state.playQueue;
      }
      if(tp==='search'){
        let list=getInterleavedSearchList();
        if(!list.length && state.searchResults.length){
          list=[...state.searchResults];
        }
        return list;
      }
      if(tp==='favorites')return state.favorites;
      if(tp==='playlist'){
        const pl=state.playlists.find(p=>p.id===state.playContext.playlistId);
        return pl?pl.tracks:[];
      }
      return getInterleavedSearchList();
    }

    function getNextTrackTarget(direction='next'){
      const list=getActiveList();
      if(!list.length)return null;
      let index=state.playContext.index ?? -1;
      if(index<0||index>=list.length){
        index=list.findIndex(track=>track.uid===state.currentTrack?.uid);
        if(index<0)index=0;
      }
      if(state.playMode==='single'||list.length===1)return {repeat:true};
      if(state.playMode==='shuffle'){
        if(list.length>1){
          let nextIndex;
          do{nextIndex=Math.floor(Math.random()*list.length);}while(nextIndex===index);
          index=nextIndex;
        }
      }else{
        index=(index+(direction==='prev'?-1:1)+list.length)%list.length;
      }
      return {
        track:list[index],
        context:{type:state.playContext.type,index,playlistId:state.playContext.playlistId}
      };
    }

    // 下一首预取：本地已有副本就直接用本地，不重复下载。
    // iOS 后台切歌重新加载网络音频会丢掉音频会话；Android WebView 后台会把隐藏页面的
    // 媒体资源加载降级挂起，同样起不来。这两个平台都提前把整首取成 blob，切歌时同步起播。
    function preloadAudio(track){
      if(!track?.audioUrl)return;
      if(track.localAudio||offlineUidFor(track)){
        stopPreloadedAudio();
        return;
      }
      if(!isIOSDevice()&&!isAndroidWebView())return;
      const url=new URL(track.audioUrl,window.location.href).href;
      if(nextAudioPreload?.url===url)return;
      stopPreloadedAudio();
      const controller=new AbortController();
      const entry={url,blobUrl:'',controller,promise:null};
      nextAudioPreload=entry;
      // 不用 fetchWithTimeout：整首预取要持续读取 body，超时器只管到响应头；
      // 直接用 entry 的 controller，stopPreloadedAudio 才能在读取过程中真正中断。
      entry.promise=fetch(url,{cache:'force-cache',credentials:'same-origin',signal:controller.signal})
        .then(response=>{
          if(!response.ok)throw new Error(`prefetch failed: ${response.status}`);
          return response.blob();
        })
        .then(blob=>{
          if(nextAudioPreload!==entry)return;
          entry.blobUrl=URL.createObjectURL(blob);
        })
        .catch(error=>{
          if(error?.name!=='AbortError')console.warn('next audio prefetch failed',error);
          if(nextAudioPreload===entry)nextAudioPreload=null;
        });
    }

    // 同步取走已经预取完成的 blob；没完成时不等待，否则会错过 iOS 的会话宽限。
    function peekPreloadedAudio(track){
      const entry=nextAudioPreload;
      const url=track?.audioUrl?new URL(track.audioUrl,window.location.href).href:'';
      if(!entry||!entry.blobUrl||entry.url!==url)return '';
      nextAudioPreload=null;
      return entry.blobUrl;
    }

    function stopPreloadedAudio(){
      const entry=nextAudioPreload;
      if(!entry)return;
      nextAudioPreload=null;
      try{entry.controller?.abort();}catch(error){}
      if(entry.blobUrl)URL.revokeObjectURL(entry.blobUrl);
    }

    async function takePreloadedAudio(track,{wait=true}={}){
      const entry=nextAudioPreload;
      const url=track?.audioUrl?new URL(track.audioUrl,window.location.href).href:'';
      if(!entry)return '';
      if(entry.url!==url){
        stopPreloadedAudio();
        return '';
      }
      if(!entry.blobUrl&&entry.promise){
        // 后台切歌不能等整首音频下载：iOS 会挂起页面，等回来播放早就停了。
        if(!wait){
          stopPreloadedAudio();
          return '';
        }
        try{await entry.promise;}catch(error){}
      }
      nextAudioPreload=null;
      if(entry.blobUrl)return entry.blobUrl;
      try{entry.controller?.abort();}catch(error){}
      return '';
    }

    function releaseActivePlaybackBlob(){
      if(!activePlaybackBlobUrl)return;
      URL.revokeObjectURL(activePlaybackBlobUrl);
      activePlaybackBlobUrl='';
    }

    function prepareUpcomingTrack(){
      const target=getNextTrackTarget('next');
      const currentUid=state.currentTrack?.uid||'';
      if(!target||target.repeat||!target.track||target.track.uid===currentUid){
        preparedNextTrack=null;
        stopPreloadedAudio();
        return;
      }
      const token=++nextTrackPrepareToken;
      const prepared={fromUid:currentUid,target,ready:false,promise:null};
      preparedNextTrack=prepared;
      // 已下载的歌提前把本地副本地址准备好，自动切歌时就不必等网络，也不再走在线预取。
      const offlineUid=offlineUidFor(target.track);
      if(offlineUid){
        stopPreloadedAudio();
        if(offlineUrlCache.get(offlineUid)){
          applyOfflineMetadata(target.track,offlineUid);
          prepared.ready=true;
        }else{
          prepared.promise=ensureOfflineUrl(target.track).then(url=>{
            if(token!==nextTrackPrepareToken||preparedNextTrack!==prepared)return;
            if(url){
              prepared.ready=true;
              return;
            }
            dropOfflineTrack(offlineUid);
            if(primeTrackAudioUrl(target.track)){
              prepared.ready=true;
              preloadAudio(target.track);
            }
          }).catch(()=>{});
        }
        return;
      }
      // 先用已有字段把音源地址定下来（纯本地计算），这样当前歌播完时
      // ended 事件里可以同步起播；歌词/封面随后再补。
      if(primeTrackAudioUrl(target.track)){
        prepared.ready=true;
        preloadAudio(target.track);
      }
      prepared.promise=ensureTrackDetails(target.track,{silent:true})
        .catch(error=>console.warn('prepare next track failed',error))
        .then(()=>{
          if(token!==nextTrackPrepareToken||preparedNextTrack!==prepared)return;
          prepared.ready=prepared.ready||Boolean(target.track.audioUrl);
          if(prepared.ready)preloadAudio(target.track);
          // 详情晚于起播到达时，补上封面/歌词。
          if(prepared.ready&&state.currentTrack?.uid===target.track.uid){
            renderTrackMetaUI(target.track);
            state.lyricLines=target.track.lrc?parseLRC(target.track.lrc):state.lyricLines;
            renderLyrics();
          }
        });
    }

    function playFromList(type,index,plId){
      let list;
      if(type==='results'||type==='queue') list=state.playQueue;
      else if(type==='search') list=getInterleavedSearchList();
      else if(type==='favorites') list=state.favorites;
      else{
        const pl=state.playlists.find(p=>p.id===plId);
        list=pl?pl.tracks:[];
      }
      if(!list.length){
        if(type!=='results')showToast(t('toastPlaylistEmpty'));
        return;
      }
      if(!Number.isInteger(index)||index<0||index>=list.length){
        showToast(t('toastPlayError'));
        return;
      }
      state.playContext={type,index,playlistId:plId||null};
      playTrack(list[index],state.playContext);
    }

    function playNext(direction,options={}){
      if(!requirePlayback())return;
      const target=getNextTrackTarget(direction);
      if(!target)return;
      if(target.repeat){
        dom.audio.currentTime=0;
        dom.audio.play().catch(()=>{});
        return;
      }
      playTrack(target.track,target.context,options);
    }

    function advanceAfterTrackEnds(){
      const finishedUid=state.currentTrack?.uid||'';
      const prepared=preparedNextTrack?.fromUid===finishedUid ? preparedNextTrack : null;
      // 只要音源地址已知就立即起播，不再等歌词/封面。
      if(prepared?.target?.track&&(prepared.ready||prepared.target.track.audioUrl)){
        playTrack(prepared.target.track,prepared.target.context,{detailsReady:prepared.ready,continuePlayback:true});
        return;
      }
      if(prepared?.promise){
        prepared.promise.finally(()=>{
          if(state.currentTrack?.uid!==finishedUid)return;
          if(prepared.ready||prepared.target?.track?.audioUrl){
            playTrack(prepared.target.track,prepared.target.context,{detailsReady:Boolean(prepared.ready),continuePlayback:true});
          }else{
            playNext('next',{continuePlayback:true});
          }
        });
        return;
      }
      playNext('next',{continuePlayback:true});
    }

    // 单曲播放彻底失败（候选线路与强制重解析都用尽）后的出路：
    // 列表里还有别的歌就自动切下一首，否则按普通播放失败收尾。
    function handleTerminalPlayFailure(message){
      consecutivePlayFailures+=1;
      const target=consecutivePlayFailures<=MAX_CONSECUTIVE_PLAY_FAILURES?getNextTrackTarget('next'):null;
      if(target&&!target.repeat&&target.track&&getActiveList().length>1){
        showToast(t('toastAutoSkipNext'));
        playNext('next',{continuePlayback:true});
        return;
      }
      if(consecutivePlayFailures>MAX_CONSECUTIVE_PLAY_FAILURES)consecutivePlayFailures=0;
      // 连跳也救不回来：必须把状态收回暂停，否则后台会一直显示“正在播放”但没声音。
      markPlaybackInterrupted();
      showToast(message||t('toastPlayError'));
      dom.playerStatus.textContent=t('playerStatusError');
    }

    function updateMediaSession(track){
      if(!navigator.mediaSession)return;
      try{
        navigator.mediaSession.metadata=new MediaMetadata({
          title:track.title||'',
          artist:track.artist||'',
          album:track.album||'',
          artwork:(track.offlineCover||track.cover)?[{src:track.offlineCover||track.cover,sizes:'300x300',type:'image/jpeg'}]:[]
        });
        navigator.mediaSession.playbackState=state.isPlaying?'playing':'paused';
      }catch(error){
        console.warn('media session update failed',error);
      }
    }

    function setupMediaSessionHandlers(){
      if(!navigator.mediaSession)return;
      const handlers={
        play:()=>dom.audio.play().catch(()=>{}),
        pause:()=>{playbackHandoff=false;dom.audio.pause();},
        // 锁屏/通知栏切歌发生在页面不可见时，沿用自动切歌的不中断策略。
        previoustrack:()=>playNext('prev',{continuePlayback:true}),
        nexttrack:()=>playNext('next',{continuePlayback:true})
      };
      Object.entries(handlers).forEach(([action,handler])=>{
        try{navigator.mediaSession.setActionHandler(action,handler);}catch(error){}
      });
      document.querySelectorAll('[data-i18n-placeholder]').forEach(el=>{
        const key=el.dataset.i18nPlaceholder;
        if(key)el.placeholder=t(key);
      });
    }

    function togglePlayPause(){
      if(!dom.audio.src)return;
      // 用户主动操作时结束切歌过渡，暂停状态照常生效。
      playbackHandoff=false;
      pendingResumeOnVisible=false;
      if(!state.isPlaying&&!requirePlayback())return;
      if(state.isPlaying)dom.audio.pause();
      else dom.audio.play().catch(e=>console.error(e));
    }

    // ===================== Android 原生桥 =====================
    // Android WebView 壳里通过 window.haloNative.playbackState(json) 上报状态，
    // 原生 PlaybackService 据此显示通知栏/锁屏控制；控制指令经 window.haloRemote 回注。

    function isNativeBridgeAvailable(){
      return isAndroidWebView()&&typeof window.haloNative?.playbackState==='function';
    }
    let lastNativeStatePush=0;
    function pushNativePlaybackState(force=false){
      if(!isNativeBridgeAvailable())return;
      const now=Date.now();
      if(!force&&now-lastNativeStatePush<1000)return;
      lastNativeStatePush=now;
      const track=state.currentTrack;
      const payload={
        playing:state.isPlaying,
        title:track?.title||'',
        artist:track?.artist||'',
        album:track?.album||'',
        cover:track?.cover||'',
        position:dom.audio.currentTime||0,
        duration:isFinite(dom.audio.duration)?dom.audio.duration:0,
        // <audio> 的真实状态：原生服务据此判断“自报播放中但其实卡住”，
        // 后台切歌没跑通时由它补发 next/play。
        elementPaused:dom.audio.paused,
        elementEnded:dom.audio.ended
      };
      try{window.haloNative.playbackState(JSON.stringify(payload));}catch(error){}
    }
    function setupNativeRemoteCommands(){
      // 原生 PlaybackService 的看门狗也会调 play()/next()：这里要做最小限度的自愈，
      // 后台被挂起的媒体加载只靠 play() 是拉不起来的。
      window.haloRemote={
        play:()=>{
          if(!dom.audio.src)return;
          if(dom.audio.ended){advanceAfterTrackEnds();return;}
          if(dom.audio.paused&&dom.audio.readyState===0)dom.audio.load();
          dom.audio.play().catch(()=>{});
        },
        pause:()=>{playbackHandoff=false;dom.audio.pause();},
        next:()=>playNext('next',{continuePlayback:true}),
        prev:()=>playNext('prev',{continuePlayback:true})
      };
      // 心跳：原生服务的看门狗要拿到当前 <audio> 的实时状态，不能只依赖 timeupdate
      // （后台卡住时 timeupdate 会停，原生就永远收不到样本）。
      if(isNativeBridgeAvailable())window.setInterval(()=>pushNativePlaybackState(),1000);
    }

    function updateBatchToolbar(){
      if(!dom.searchBatchToolbar)return;
      const allTracks=getInterleavedSearchList();
      dom.searchBatchToolbar.style.display=allTracks.length?'':'none';
      if(dom.searchSelectToggle)dom.searchSelectToggle.style.display=allTracks.length?'':'none';
      const allSelected=allTracks.length>0&&allTracks.every(track=>state.selectedSearchUids.has(track.uid));
      dom.searchBatchSelectAll.checked=allSelected;
      dom.searchBatchSelectAll.title=t(allSelected?'searchBatchUnselectAll':'searchBatchSelectAll');
      dom.searchBatchSelectAll.setAttribute('aria-label',dom.searchBatchSelectAll.title);
    }

    // Multi-select is opt-in on touch: a checkbox on every row makes the result
    // list read as a form. The body class drives the CSS that swaps the status
    // text for the batch actions and reveals the row checkboxes.
    function setSearchSelectMode(on){
      state.searchSelectMode=Boolean(on);
      document.body.classList.toggle('search-selecting',state.searchSelectMode);
      if(dom.searchSelectToggle){
        dom.searchSelectToggle.textContent=state.searchSelectMode?'取消':'选择';
        dom.searchSelectToggle.setAttribute('aria-pressed',String(state.searchSelectMode));
      }
      if(!state.searchSelectMode)state.selectedSearchUids.clear();
      updateBatchToolbar();
      renderMiniSearchList();
    }

    function exitSearchSelectMode(){
      if(state.searchSelectMode)setSearchSelectMode(false);
    }

    function toggleSearchTrackSelection(uid){
      if(state.selectedSearchUids.has(uid))state.selectedSearchUids.delete(uid);
      else state.selectedSearchUids.add(uid);
      updateBatchToolbar();
    }

    function addTracksToPlaylist(tracks,pl){
      if(!pl||!Array.isArray(tracks))return 0;
      const existing=new Set(pl.tracks.map(track=>track.uid));
      let added=0;
      tracks.forEach(track=>{
        if(!track||existing.has(track.uid))return;
        pl.tracks.push(track);
        existing.add(track.uid);
        added++;
      });
      if(added){saveLibraryToStorage();renderPlaylistList();}
      return added;
    }

    function addSelectedToFavorites(){
      const allTracks=getInterleavedSearchList();
      if(!allTracks.length){showToast(t('searchBatchNoResults'));return;}
      if(!requireLibraryAccess())return;
      const tracks=allTracks.filter(track=>state.selectedSearchUids.has(track.uid));
      if(!tracks.length){showToast(t('searchBatchNeedSelection'));return;}
      const existing=new Set(state.favorites.map(track=>track.uid));
      let added=0;
      tracks.forEach(track=>{
        if(existing.has(track.uid))return;
        state.favorites.push(track);
        existing.add(track.uid);
        added++;
      });
      const skipped=tracks.length-added;
      saveLibraryToStorage();
      state.selectedSearchUids.clear();
      updateBatchToolbar();
      renderMiniSearchList();
      renderPlaylistList();
      showToast(added
        ?bilingual(
            `已加入收藏 ${added} 首${skipped?`，${skipped} 首已在收藏中`:''}`,
            `Added ${added} to favorites${skipped?` · ${skipped} already saved`:''}`
          )
        :bilingual('已在收藏中，无需重复添加','Already in favorites'),3000);
    }

    function addSelectedToPlayQueue(){
      const allTracks=getInterleavedSearchList();
      if(!allTracks.length){showToast(t('searchBatchNoResults'));return;}
      const tracks=allTracks.filter(track=>state.selectedSearchUids.has(track.uid));
      if(!tracks.length){showToast(t('searchBatchNeedSelection'));return;}
      const existing=new Set(state.playQueue.map(track=>track.uid));
      let added=0;
      tracks.forEach(track=>{
        if(existing.has(track.uid))return;
        state.playQueue.push(track);
        existing.add(track.uid);
        added++;
      });
      const skipped=tracks.length-added;
      savePlayQueueToStorage();
      renderPlaylistList();
      showToast(added
        ?bilingual(
            `已加入播放列表 ${added} 首${skipped?`，${skipped} 首已在列表中`:''}`,
            `Added ${added} to queue${skipped?` · ${skipped} already queued`:''}`
          )
        :bilingual('已在播放列表，无需重复添加','Already in the queue'),3000);
    }

    function openBatchSavePlaylistModal(){
      const allTracks=getInterleavedSearchList();
      if(!allTracks.length){showToast(t('searchBatchNoResults'));return;}
      if(!requireLibraryAccess())return;
      const tracks=allTracks.filter(track=>state.selectedSearchUids.has(track.uid));
      if(!tracks.length){showToast(t('searchBatchNeedSelection'));return;}
      state.batchTracks=tracks;
      renderSavePlaylistOptions();
      dom.savePlaylistModal.classList.add('show');
      dom.savePlaylistModal.setAttribute('aria-hidden','false');
    }

    function toggleFavoriteCurrent(){
      if(!requireLibraryAccess())return;
      const tr=state.currentTrack; if(!tr)return;
      const i=state.favorites.findIndex(x=>x.uid===tr.uid);
      if(i>=0){state.favorites.splice(i,1);showToast(t('toastRemovedFavorite'));}
      else{state.favorites.push(tr);showToast(t('toastAddedFavorite'));}
      saveLibraryToStorage();
      updateMainFavButton();
      renderPlaylistList();
    }

    function addTrackToPlaylist(track, pl){
      if(!track||!pl)return false;
      const name=pl.name||bilingual('未命名歌单','Untitled playlist');
      if(pl.tracks.some(tk=>tk.uid===track.uid)){
        showToast(bilingual(`已在歌单「${name}」，无需重复添加`,`Already in “${name}”`),3000);
        return false;
      }
      pl.tracks.push(track);
      saveLibraryToStorage();
      renderPlaylistList();
      showToast(bilingual(`已加入歌单「${name}」`,`Added to “${name}”`),3000);
      return true;
    }

    function addToPlayQueue(track){
      if(!track)return false;
      if(state.playQueue.some(item=>item.uid===track.uid)){
        showToast(bilingual('已在播放列表，无需重复添加','Already in the queue'));
        return false;
      }
      state.playQueue.push(track);
      savePlayQueueToStorage();
      renderPlaylistList();
      showToast(bilingual('已加入播放列表','Added to queue'));
      return true;
    }

    function removeFromPlayQueue(trackUid){
      const index=state.playQueue.findIndex(track=>track.uid===trackUid);
      if(index<0)return;
      const removed=state.playQueue.splice(index,1)[0];
      if(state.playContext.type==='results' || state.playContext.type==='queue'){
        if(state.currentTrack?.uid===removed?.uid){
          state.playContext.index=state.playQueue.length ? Math.min(index,state.playQueue.length-1) : -1;
        }else if(index<state.playContext.index){
          state.playContext.index-=1;
        }else if(state.playContext.index>=state.playQueue.length){
          state.playContext.index=state.playQueue.length-1;
        }
      }
      savePlayQueueToStorage();
      renderPlaylistList();
      showToast(t('queueRemove'));
    }

    function clearPlayQueue(){
      if(!state.playQueue.length)return;
      if(typeof window.confirm==='function'&&!window.confirm(t('confirmClearQueue')))return;
      state.playQueue=[];
      if(state.playContext.type==='results'||state.playContext.type==='queue'){
        state.playContext={type:'queue',index:-1,playlistId:null};
      }
      savePlayQueueToStorage();
      renderPlaylistList();
      showToast(t('toastQueueCleared'));
    }

    function renderSavePlaylistOptions(){
      dom.savePlaylistOptions.innerHTML='';
      const tracks=state.batchTracks.length?[...state.batchTracks]:(state.currentTrack?[state.currentTrack]:[]);
      const isBatch=state.batchTracks.length>0;
      if(dom.savePlaylistTitle)dom.savePlaylistTitle.textContent=t(isBatch?'searchBatchPlaylistTitle':'saveToPlaylistTitle');
      if(dom.savePlaylistDescription)dom.savePlaylistDescription.textContent=t(isBatch?'searchBatchPlaylistDescription':'saveToPlaylistDescription');
      if(!state.playlists.length){
        const empty=document.createElement('div');
        empty.className='save-playlist-empty';
        empty.textContent=t('saveToPlaylistEmpty');
        dom.savePlaylistOptions.appendChild(empty);
        return;
      }
      state.playlists.forEach(pl=>{
        const savedCount=tracks.filter(track=>pl.tracks.some(item=>item.uid===track.uid)).length;
        const saved=savedCount===tracks.length;
        const option=document.createElement('button');
        option.type='button';
        option.className='save-playlist-option ripple-target';
        option.disabled=saved;
        const copy=document.createElement('span');
        const name=document.createElement('strong');
        const count=document.createElement('small');
        const marker=document.createElement('b');
        name.textContent=pl.name;
        count.textContent=`${pl.tracks.length} 首歌曲`;
        marker.textContent=saved?t('playlistAlreadyContains'):'+';
        copy.appendChild(name);copy.appendChild(count);
        option.appendChild(copy);option.appendChild(marker);
        option.addEventListener('click',()=>{
          const added=addTracksToPlaylist(tracks,pl);
          const skipped=tracks.length-added;
          const playlistName=pl.name||bilingual('未命名歌单','Untitled playlist');
          if(added){
            showToast(isBatch
              ?bilingual(
                  `已加入歌单「${playlistName}」${added} 首${skipped?`，${skipped} 首已在歌单中`:''}`,
                  `Added ${added} to “${playlistName}”${skipped?` · ${skipped} already in it`:''}`
                )
              :bilingual(`已加入歌单「${playlistName}」`,`Added to “${playlistName}”`),3000);
            closeSavePlaylistModal();
            if(isBatch){
              state.selectedSearchUids.clear();
              updateBatchToolbar();
              renderMiniSearchList();
            }
          }else{
            showToast(bilingual(`已在歌单「${playlistName}」，无需重复添加`,`Already in “${playlistName}”`),3000);
          }
        });
        dom.savePlaylistOptions.appendChild(option);
      });
    }

    function openSavePlaylistModal(){
      if(!requireLibraryAccess())return;
      if(!state.currentTrack){showToast(t('toastNoCurrentTrack'));return;}
      renderSavePlaylistOptions();
      dom.savePlaylistModal.classList.add('show');
      dom.savePlaylistModal.setAttribute('aria-hidden','false');
    }

    function closeSavePlaylistModal(){
      dom.savePlaylistModal.classList.remove('show');
      dom.savePlaylistModal.setAttribute('aria-hidden','true');
      state.batchTracks=[];
    }

    function parseVersion(value){
      const match=String(value==null?'':value).trim().replace(/^v/i,'').match(/^(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:[-+].*)?$/);
      if(!match)return null;
      return [Number(match[1]),Number(match[2]||0),Number(match[3]||0)];
    }

    function compareVersions(a,b){
      const av=parseVersion(a);
      const bv=parseVersion(b);
      if(!av||!bv)return 0;
      for(let i=0;i<3;i++){
        if(av[i]>bv[i])return 1;
        if(av[i]<bv[i])return -1;
      }
      return 0;
    }

    function isAndroidWebView(){
      const userAgent=navigator.userAgent||'';
      if(window.haloDesktop||!/Android/i.test(userAgent))return false;
      if(/\bwv\b/i.test(userAgent)||/; wv\)/i.test(userAgent))return true;
      if(!/(Chrome|CriOS|Firefox|FxiOS|EdgA|OPR|SamsungBrowser)\//i.test(userAgent))return true;
      return /Version\/\d+\.\d+/i.test(userAgent);
    }

    function isIOSDevice(){
      if(window.haloDesktop)return false;
      if(/iPad|iPhone|iPod/.test(navigator.userAgent||''))return true;
      return navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
    }

    function isStandaloneApp(){
      return navigator.standalone===true||window.matchMedia('(display-mode: standalone)').matches;
    }

    function isIOSSafari(){
      return !/CriOS|FxiOS|EdgiOS|OPiOS|MicroMessenger|QQ\//.test(navigator.userAgent||'');
    }

    function closeAndroidUpdateModal(){
      dom.androidUpdateModal.classList.remove('show');
      dom.androidUpdateModal.setAttribute('aria-hidden','true');
      pendingAndroidUpdateUrl='';
    }

    function dismissAndroidUpdate(version){
      try{sessionStorage.setItem(ANDROID_UPDATE_STORAGE_KEY,String(version));}catch(e){}
      closeAndroidUpdateModal();
    }

    function showAndroidUpdateModal(data,latestVersion){
      const android=data&&typeof data.android==='object'?data.android:{};
      const rawUrl=android.url||data.url||'';
      let updateUrl='';
      try{
        const parsed=new URL(rawUrl,window.location.href);
        if(parsed.protocol==='https:')updateUrl=parsed.href;
      }catch(e){}
      pendingAndroidUpdateUrl=updateUrl;
      pendingAndroidUpdateVersion=String(latestVersion);
      dom.androidUpdateVersion.textContent=`HALO Music ${latestVersion}`;
      dom.androidUpdateCurrent.textContent=`当前版本 ${APP_VERSION} · 最新版本 ${latestVersion}`;
      dom.androidUpdateNotes.replaceChildren();
      const notes=Array.isArray(data.releaseNotes)?data.releaseNotes:[];
      (notes.length?notes:['优化播放体验']).forEach(note=>{
        const item=document.createElement('li');
        item.textContent=String(note);
        dom.androidUpdateNotes.appendChild(item);
      });
      dom.androidUpdateInstall.disabled=!updateUrl;
      dom.androidUpdateInstall.title=updateUrl?'下载并安装 Android 更新':'暂时没有可用的下载地址';
      dom.androidUpdateModal.classList.add('show');
      dom.androidUpdateModal.setAttribute('aria-hidden','false');
    }

    async function checkForAndroidUpdate(){
      if(!isAndroidWebView())return;
      try{
        const response=await fetch('/api/version',{cache:'no-store',credentials:'same-origin'});
        if(!response.ok)return;
        const data=await response.json();
        const latestVersion=(data&&data.android&&data.android.version)||data&&data.version;
        if(compareVersions(latestVersion,APP_VERSION)<=0)return;
        let dismissedVersion='';
        try{dismissedVersion=sessionStorage.getItem(ANDROID_UPDATE_STORAGE_KEY)||'';}catch(e){}
        if(dismissedVersion===String(latestVersion))return;
        if(dom.loginModal.classList.contains('show')){
          window.setTimeout(()=>checkForAndroidUpdate(),500);
          return;
        }
        showAndroidUpdateModal(data,latestVersion);
      }catch(error){
        console.warn('Android update check failed:',error);
      }
    }

    function createPlaylistForTrack(){
      if(state.batchTracks.length){
        pendingPlaylistTracks=[...state.batchTracks];
        closeSavePlaylistModal();
        createPlaylistForCurrentTrack=false;
        openPlaylistModal();
        return;
      }
      closeSavePlaylistModal();
      createPlaylistForCurrentTrack=true;
      openPlaylistModal();
    }

    function deleteSelectedPlaylist(){
      if(!requireLibraryAccess())return;
      const plId=getSelectedPlaylistId();
      if(!plId){showToast(t('toastNeedPlaylistSelected'));return;}
      const idx=state.playlists.findIndex(p=>p.id===plId);
      if(idx<0){showToast(t('toastNeedPlaylistSelected'));return;}
      if(!window.confirm(t('confirmDeletePlaylist')))return;

      state.playlists.splice(idx,1);
      if(state.mobilePlaylistDetailId===plId)state.mobilePlaylistDetailId=null;
      const next=state.playlists[Math.min(idx,state.playlists.length-1)]||state.playlists[0]||null;
      state.playContext.playlistId=next?next.id:null;
      if(state.playContext.type==='playlist' && !next){
        state.playContext.index=-1;
      }
      renderPlaylistOptions();
      saveLibraryToStorage();
      renderPlaylistList();
      showToast(t('toastPlaylistDeleted'));
    }

    function removeTrackFromCurrentPlaylist(trackUid){
      if(!requireLibraryAccess())return;
      const plId=getSelectedPlaylistId();
      const pl=state.playlists.find(p=>p.id===plId);
      if(!pl)return;
      const idx=pl.tracks.findIndex(tk=>tk.uid===trackUid);
      if(idx<0)return;
      if(!window.confirm(t('confirmRemoveTrack')))return;

      const removed=pl.tracks.splice(idx,1)[0];
      if(state.playContext.type==='playlist' && state.playContext.playlistId===plId){
        if(state.currentTrack && removed && state.currentTrack.uid===removed.uid){
          state.playContext.index=pl.tracks.length ? Math.min(idx,pl.tracks.length-1) : -1;
        }else if(idx<state.playContext.index){
          state.playContext.index-=1;
        }else if(state.playContext.index>=pl.tracks.length){
          state.playContext.index=pl.tracks.length-1;
        }
      }
      saveLibraryToStorage();
      renderPlaylistList();
      showToast(t('toastTrackRemovedFromPlaylist'));
    }

    // ===================== 搜索结果 / 播放列表渲染 =====================

    // ===================== 发现区块（搜索空态） =====================

    function buildNoResultEmpty(){
      const empty=document.createElement('div');
      empty.className='search-empty-state';
      const icon=document.createElement('div');
      icon.className='search-empty-icon';
      icon.setAttribute('aria-hidden','true');
      icon.innerHTML='<svg viewBox="0 0 24 24" focusable="false"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg>';
      const title=document.createElement('strong');
      title.textContent='没有找到相关歌曲';
      const copy=document.createElement('span');
      copy.textContent='换个关键词再试一次';
      empty.append(icon,title,copy);
      return empty;
    }

    function buildGenreSection(){
      const section=document.createElement('section');
      section.className='discovery-genres';
      const head=document.createElement('div');
      head.className='discovery-section-head';
      head.textContent=bilingual('浏览分类','Browse categories');
      section.appendChild(head);
      const grid=document.createElement('div');
      grid.className='discovery-genre-grid';
      [
        ['华语流行','华语流行','linear-gradient(135deg,#f43f5e 0%,#be123c 100%)','MANDARIN POP'],
        ['摇滚现场','摇滚','linear-gradient(135deg,#f59e0b 0%,#b45309 100%)','ROCK & LIVE'],
        ['深夜情绪','深夜情感','linear-gradient(135deg,#4f46e5 0%,#1e1b4b 100%)','LATE NIGHT'],
        ['R&B','R&B','linear-gradient(135deg,#a855f7 0%,#7e22ce 100%)','SOUL GROOVE'],
        ['轻音乐','轻音乐','linear-gradient(135deg,#14b8a6 0%,#0f766e 100%)','INSTRUMENTAL'],
        ['粤语经典','粤语经典','linear-gradient(135deg,#0ea5e9 0%,#0369a1 100%)','CANTOPOP']
      ].forEach(([label,query,gradient,tag])=>{
        const card=document.createElement('button');
        card.type='button';
        card.className='discovery-genre-card ripple-target';
        card.style.setProperty('--genre-grad',gradient);
        card.innerHTML=`<span class="discovery-genre-copy"><strong>${label}</strong><small>${tag}</small></span><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>`;
        card.addEventListener('click',()=>{
          dom.searchInput.value=query;
          state.searchKeyword=query;
          state.noMoreResults=false;
          exitSearchSelectMode();
          searchAllSources(true);
        });
        grid.appendChild(card);
      });
      section.appendChild(grid);
      return section;
    }

    function buildHomeChartSection(){
      const section=document.createElement('section');
      section.className='home-chart-section';
      const head=document.createElement('div');
      head.className='home-chart-head';
      const title=document.createElement('div');
      title.className='discovery-section-head';
      title.textContent=bilingual('热门榜单','Top charts');
      const more=document.createElement('button');
      more.type='button';
      more.className='discovery-history-clear';
      more.textContent=bilingual('查看全部','See all');
      more.addEventListener('click',()=>{
        if(window.matchMedia('(max-width: 760px)').matches)setMobileView('toplist');
        else setDesktopView('toplist');
      });
      head.append(title,more);
      section.appendChild(head);

      const key='hot';
      const cacheKey=`${uiLang()}:${key}`;
      const tracks=cachedToplist(key);
      const isEn=uiLang()==='en';

      if(tracks&&tracks.length){
        const row=document.createElement('div');
        row.className='home-chart-row';
        tracks.slice(0,5).forEach((rowData,index)=>{
          const trackUid=isEn?`apple-${rowData.id}`:`netease-${rowData.id}`;
          const card=document.createElement('button');
          card.type='button';
          card.className='home-chart-card ripple-target';
          card.dataset.trackUid=trackUid;
          card.dataset.trackTitle=rowData.title||'';
          card.dataset.trackArtist=rowData.artist||'';
          if(rowMatchesCurrent(trackUid,rowData.title,rowData.artist))card.classList.add('playing');

          const art=document.createElement('span');
          art.className='home-chart-art';
          const cover=coverUrlFor(rowData.cover,220);
          if(cover){
            const img=document.createElement('img');
            img.src=cover;
            img.alt='';
            img.loading='lazy';
            img.decoding='async';
            img.referrerPolicy='no-referrer';
            img.onerror=()=>{img.remove();art.innerHTML=ICONS.note;};
            art.appendChild(img);
          }else art.innerHTML=ICONS.note;
          const rank=document.createElement('span');
          rank.className='home-chart-rank';
          rank.textContent=String(index+1).padStart(2,'0');
          const mark=document.createElement('span');
          mark.className='home-chart-play discovery-play-mark';
          mark.innerHTML=playIcon(rowMatchesCurrent(trackUid,rowData.title,rowData.artist));
          art.append(rank,mark);

          const copy=document.createElement('span');
          copy.className='home-chart-copy';
          const titleEl=document.createElement('strong');
          titleEl.textContent=rowData.title||bilingual('未知歌曲','Unknown song');
          const artistEl=document.createElement('span');
          artistEl.textContent=rowData.artist||'';
          copy.append(titleEl,artistEl);
          card.append(art,copy);

          card.addEventListener('click',async()=>{
            if(rowMatchesCurrent(trackUid,rowData.title,rowData.artist)){dom.audio.pause();return;}
            if(isEn){
              const played=await playHistoryTrack({title:rowData.title,artist:rowData.artist,cover:rowData.cover});
              if(played?.uid){card.dataset.trackUid=played.uid;updatePlayMarks();}
              return;
            }
            playChartRows(tracks,index);
          });
          row.appendChild(card);
        });
        section.appendChild(row);
      }else if(toplistFailed[cacheKey]){
        const status=document.createElement('div');
        status.className='home-chart-status';
        status.textContent=bilingual('榜单每日 02:00 更新，稍后再来看看','Charts update daily at 02:00. Check back soon.');
        section.appendChild(status);
      }else{
        const row=document.createElement('div');
        row.className='home-chart-row';
        for(let i=0;i<5;i+=1){
          const card=document.createElement('div');
          card.className='home-chart-card is-skeleton';
          card.innerHTML='<span class="home-chart-art"></span><span class="home-chart-copy"><strong></strong><span></span></span>';
          row.appendChild(card);
        }
        section.appendChild(row);
        if(!toplistLoading[cacheKey])loadToplist(key);
      }
      return section;
    }

    function buildQuickSearchStrip(){
      const wrap=document.createElement('div');
      wrap.className='search-quick-chips';
      ['周杰伦','陈奕迅','林俊杰','华语流行','夜曲','轻音乐'].forEach(term=>{
        const btn=document.createElement('button');
        btn.type='button';
        btn.className='search-quick-chip ripple-target';
        btn.textContent=term;
        btn.addEventListener('click',()=>{
          dom.searchInput.value=term;
          state.searchKeyword=term;
          state.noMoreResults=false;
          exitSearchSelectMode();
          searchAllSources(true);
        });
        wrap.appendChild(btn);
      });
      return wrap;
    }

    function buildDiscoveryBlock(){
      const block=document.createElement('div');
      block.className='discovery-block';
      block.appendChild(buildQuickSearchStrip());
      block.appendChild(buildRecommendedArtistsSection());
      block.appendChild(buildGenreSection());
      return block;
    }

    // 精确还原一首网易歌曲（榜单、试听替换共用）：搜索结果里的网易云行就是这个结构。
    function neteaseTrackFromRow(row){
      const id=row.id;
      return {
        uid:`netease-${id}`,
        source:'netease',
        keyword:`${row.title||''} ${row.artist||''}`.trim(),
        songid:id,
        title:row.title,
        artist:row.artist,
        album:'',
        cover:row.cover||null,
        audioUrl:`/api/music?action=netease_audio&id=${id}`,
        lrc:null,
        lrcUrl:`/api/music?action=netease_lyric&id=${id}`,
        detailsLoaded:false,
        quality:null,
        qualityLabel:null
      };
    }
    function playNeteaseTrack(id,title,artist,cover){
      const track=neteaseTrackFromRow({id,title,artist,cover});
      state.trackMap.set(track.uid,track);
      playTrack(track,{type:'search',index:-1,playlistId:null});
    }
    function playChartRows(rows,startIndex=0,shuffle=false){
      if(!rows||!rows.length)return false;
      const queue=rows.map(neteaseTrackFromRow);
      if(shuffle){
        for(let i=queue.length-1;i>0;i-=1){
          const j=Math.floor(Math.random()*(i+1));
          [queue[i],queue[j]]=[queue[j],queue[i]];
        }
      }
      const index=Math.max(0,Math.min(shuffle?0:startIndex,queue.length-1));
      state.playQueue=queue;
      queue.forEach(track=>state.trackMap.set(track.uid,track));
      savePlayQueueToStorage();
      renderPlaylistList();
      state.playContext={type:'queue',index,playlistId:null};
      playTrack(queue[index],state.playContext);
      return true;
    }

    // ===================== 热门榜单 =====================

    function cachedToplist(key){
      const entry=toplistCache[`${uiLang()}:${key}`];
      return entry&&Date.now()-entry.at<TOPLIST_TTL?entry.tracks:null;
    }

    async function loadToplist(key){
      const cacheKey=`${uiLang()}:${key}`;
      if(toplistLoading[cacheKey]||cachedToplist(key))return;
      toplistLoading[cacheKey]=true;
      try{
        const response=await fetchWithTimeout(`/api/music?action=netease_toplist&chart=${encodeURIComponent(key)}&locale=${uiLang()}&limit=50`,{},12000);
        const json=await response.json();
        const tracks=Array.isArray(json?.data?.tracks)?json.data.tracks:[];
        if(tracks.length)toplistCache[cacheKey]={tracks,at:Date.now(),lang:uiLang()};
        else toplistFailed[cacheKey]=true;
      }catch(error){
        console.warn('toplist load failed',error);
        toplistFailed[cacheKey]=true;
      }finally{
        toplistLoading[cacheKey]=false;
      }
      // 数据到位后刷新发现页推荐与榜单页。
      if(!state.searchKeyword&&!state.searchInProgress)renderMiniSearchList();
      renderToplistPage();
    }

    // 网易图床返回 http:// 地址，https 页面会被拦成 mixed content，统一升级；
    // music.126.net 支持 ?param=WxH 缩放，Apple/Wikimedia 也按展示尺寸改小，减少首屏体积。
    function coverUrlFor(raw,size){
      let url=String(raw||'').replace(/^http:\/\//i,'https://');
      if(!url)return '';
      // 酷我图床 img1.kwcdn.kuwo.cn 证书失效，统一换成 img4.kuwo.cn。
      url=url.replace(/^https:\/\/([a-z0-9-]+\.)*kuwo\.cn\//i,'https://img4.kuwo.cn/');
      if(size&&/music\.126\.net/.test(url)){
        return `${url.split('?')[0]}?param=${size}y${size}`;
      }
      if(size&&/mzstatic\.com/.test(url)){
        return url.replace(/\/(\d+)x(\d+)bb\.(jpg|jpeg|png|webp)$/i,(m,w,h,ext)=>{
          const target=Math.min(Math.max(Number(size),60),Number(w)||size);
          return `/${target}x${target}bb.${ext}`;
        });
      }
      if(size&&/y\.gtimg\.cn/.test(url)){
        // QQ 图床只提供固定的几档尺寸，取最接近的。
        const target=Number(size)>=300?300:Number(size)>=150?150:90;
        return url.replace(/T002R\d+x\d+M/,`T002R${target}x${target}M`);
      }
      if(size&&/thumb\.wikimedia\.org/.test(url)){
        const target=Math.min(Math.max(Number(size)*2,120),330);
        return url.replace(/\/(\d+)px-/,`/${target}px-`);
      }
      return url;
    }

    // ===================== 试听片段换完整音源 =====================
    // 网易免费音源对部分版权歌曲只返回 30 秒试听。loadedmetadata 时检测时长，
    // 命中就换 QQ(QQ源) 音源的完整版，并记住替换关系，下次直接播完整版。

    const PREVIEW_MAX_SECONDS = 35;
    const PREVIEW_SWAP_KEY = 'halo-music-preview-swaps-v1';
    const PREVIEW_SWAP_LIMIT = 60;

    function readPreviewSwaps(){
      try{
        const raw=localStorage.getItem(PREVIEW_SWAP_KEY);
        const map=raw?JSON.parse(raw):null;
        return map&&typeof map==='object'?map:{};
      }catch(e){
        return {};
      }
    }
    function lookupPreviewSwap(uid){
      if(!uid)return null;
      const swapped=readPreviewSwaps()[uid];
      return swapped && swapped.source!=='qq' ? deserializeTrack(swapped) : null;
    }
    function rememberPreviewSwap(uid,track){
      if(!uid||!track)return;
      const map=readPreviewSwaps();
      map[uid]=serializeTrack(track);
      const keys=Object.keys(map);
      if(keys.length>PREVIEW_SWAP_LIMIT)delete map[keys[0]];
      try{localStorage.setItem(PREVIEW_SWAP_KEY,JSON.stringify(map));}catch(e){}
    }

    async function handlePreviewClip(track){
      const requestToken=playbackRequestToken;
      // 试听片段不删歌、不跳歌：按平台顺序换一个完整版继续播。
      // 每个平台只试一次，避免 A→B→A 来回换源。
      const tried=Array.isArray(track._previewTried)?track._previewTried:[];
      if(!tried.includes(track.source))tried.push(track.source);
      track._previewTried=tried;
      const chain={
        netease:['kuwo','migu','qq'],
        qq:['kuwo','migu','netease'],
        kuwo:['migu','qq','netease'],
        migu:['kuwo','qq','netease']
      }[track.source]||['kuwo','migu','qq'];
      const remaining=chain.filter(source=>!tried.includes(source));
      if(!remaining.length){
        handleTerminalPlayFailure('这首歌在免费音源只有试听片段');
        return;
      }
      dom.playerStatus.textContent='试听片段，正在切换完整音源…';
      for(const source of remaining){
        try{
          const next=source==='qq'
            ? await matchJooxTrack(track.title,track.artist)
            : await matchApicxTrack(source,track.title,track.artist);
          if(!next)continue;
          if(requestToken!==playbackRequestToken)return;
          next._previewTried=tried.concat(next.source);
          next.cover=track.cover||next.cover||null;
          state.trackMap.set(next.uid,next);
          rememberPreviewSwap(track.uid,next);
          const ctx=state.playContext?.type?state.playContext:{type:'search',index:-1,playlistId:null};
          await playTrack(next,ctx,{continuePlayback:true});
          if(requestToken!==playbackRequestToken)return;
          showToast(t('toastPreviewSwap'));
          return;
        }catch(error){
          console.warn('preview swap failed',source,error);
        }
      }
      if(requestToken!==playbackRequestToken)return;
      handleTerminalPlayFailure('免费音源没有这首歌的完整版');
    }

    function buildToplistArt(row,index){
      const art=document.createElement('span');
      art.className='discovery-art'+(index===undefined?'':' discovery-art-sm');
      const cover=coverUrlFor(row.cover,90);
      if(cover){
        const img=document.createElement('img');
        img.src=cover;img.alt='';img.referrerPolicy='no-referrer';img.loading='lazy';img.decoding='async';
        img.onerror=()=>{img.remove();art.innerHTML=ICONS.note;};
        art.appendChild(img);
      }else art.innerHTML=ICONS.note;
      return art;
    }

    // ===================== 榜单页 =====================

    function chartCardIcon(key){
      if(key==='new')return '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5l1.8 4.7 4.7 1.8-4.7 1.8L12 16.5l-1.8-4.7L5.5 10l4.7-1.8L12 3.5Z"/><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z"/></svg>';
      if(key==='rise')return '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l6-6 4 4 7-8"/><path d="M15 7h5v5"/></svg>';
      return '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 20v-8M12 20V5M19 20v-5"/></svg>';
    }

    function chartCardGradient(key){
      if(key==='new')return 'linear-gradient(135deg,#8b5cf6 0%,#2563eb 100%)';
      if(key==='rise')return 'linear-gradient(135deg,#f59e0b 0%,#e11d48 100%)';
      return 'linear-gradient(135deg,#2e9e5b 0%,#0e7490 100%)';
    }

    function renderToplistPage(){
      if(!dom.toplistPage)return;
      dom.toplistPage.replaceChildren();

      const head=document.createElement('div');
      head.className='chart-page-head';
      const eyebrow=document.createElement('span');
      eyebrow.className='chart-eyebrow';
      eyebrow.textContent=bilingual('榜单 · 每日更新','CHARTS · DAILY');
      const title=document.createElement('h1');
      title.className='chart-page-title';
      title.textContent=bilingual('榜单','Charts');
      const sub=document.createElement('p');
      sub.className='chart-page-sub';
      sub.textContent=bilingual('正在流行的音乐，按热度排序。','What’s hot right now, ranked by plays.');
      head.append(eyebrow,title,sub);
      dom.toplistPage.appendChild(head);

      const cards=document.createElement('div');
      cards.className='chart-card-grid';
      TOPLIST_CHARTS.forEach(chart=>{
        const cached=cachedToplist(chart.key);
        const cacheKey=`${uiLang()}:${chart.key}`;
        if(!cached&&!toplistLoading[cacheKey]&&!toplistFailed[cacheKey])loadToplist(chart.key);
        const cover=cached&&cached.length?coverUrlFor(cached[0].cover,500):'';
        const card=document.createElement('button');
        card.type='button';
        card.className='chart-card ripple-target'+(chart.key===activeToplistChart?' is-active':'');
        card.style.setProperty('--card-grad',chartCardGradient(chart.key));
        if(cover)card.style.setProperty('--card-cover',`url("${cover}")`);

        const art=document.createElement('span');
        art.className='chart-card-art';
        if(cover){
          const img=document.createElement('img');
          img.src=cover;
          img.alt='';
          img.loading='lazy';
          img.referrerPolicy='no-referrer';
          img.onerror=()=>{img.remove();art.insertAdjacentHTML('afterbegin',chartCardIcon(chart.key));};
          art.appendChild(img);
        }else{
          art.innerHTML=chartCardIcon(chart.key);
        }
        const badge=document.createElement('span');
        badge.className='chart-card-badge';
        badge.textContent='TOP 20';
        const play=document.createElement('span');
        play.className='chart-card-play';
        play.innerHTML=ICONS.play;
        art.append(badge,play);

        const copy=document.createElement('span');
        copy.className='chart-card-copy';
        const copyEyebrow=document.createElement('span');
        copyEyebrow.className='chart-card-eyebrow';
        copyEyebrow.textContent='HALO CHART';
        const copyTitle=document.createElement('strong');
        copyTitle.className='chart-card-title';
        copyTitle.textContent=chartLabel(chart);
        const copySub=document.createElement('span');
        copySub.className='chart-card-sub';
        copySub.textContent=cached&&cached.length
          ?bilingual('TOP 20 · 每日更新','TOP 20 · Updated daily')
          :bilingual('点击查看榜单','Open chart');
        copy.append(copyEyebrow,copyTitle,copySub);

        card.append(art,copy);
        card.addEventListener('click',()=>{
          activeToplistChart=chart.key;
          renderToplistPage();
        });
        cards.appendChild(card);
      });
      dom.toplistPage.appendChild(cards);

      const chart=TOPLIST_CHARTS.find(item=>item.key===activeToplistChart)||TOPLIST_CHARTS[0];
      dom.toplistPage.appendChild(buildChartDetail(chart));
    }

    function buildChartDetail(chart){
      const tracks=cachedToplist(chart.key)||[];
      const cacheKey=`${uiLang()}:${chart.key}`;
      const isEn=uiLang()==='en';

      const detail=document.createElement('section');
      detail.className='chart-detail';

      const head=document.createElement('div');
      head.className='chart-detail-head';
      const copy=document.createElement('div');
      copy.className='chart-detail-copy';
      const eyebrow=document.createElement('span');
      eyebrow.className='chart-detail-eyebrow';
      eyebrow.textContent=bilingual('完整榜单','Full chart');
      const title=document.createElement('h2');
      title.className='chart-detail-title';
      title.textContent=`${chartLabel(chart)} · TOP 20`;
      const sub=document.createElement('p');
      sub.className='chart-detail-sub';
      if(tracks.length)sub.textContent=bilingual(`每日 02:00 更新 · 共 ${tracks.length} 首`,`Updated daily · ${tracks.length} songs`);
      else if(toplistFailed[cacheKey])sub.textContent=bilingual('暂时无法获取榜单，稍后再来看看','Chart unavailable right now — check back soon');
      else sub.textContent=bilingual('正在获取榜单…','Loading chart…');
      copy.append(eyebrow,title,sub);

      const actions=document.createElement('div');
      actions.className='chart-detail-actions';
      const playBtn=document.createElement('button');
      playBtn.type='button';
      playBtn.className='btn chart-detail-play';
      playBtn.disabled=!tracks.length;
      playBtn.innerHTML=`${ICONS.play}<span>${bilingual('播放全部','Play all')}</span>`;
      const shuffleBtn=document.createElement('button');
      shuffleBtn.type='button';
      shuffleBtn.className='btn btn-ghost chart-detail-shuffle';
      shuffleBtn.disabled=!tracks.length;
      shuffleBtn.innerHTML=`<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 7.5h2.5c2.4 0 3.6 1.5 6 4.5s3.6 4.5 6 4.5h2.5"/><path d="M3.5 16.5h2.5c2.4 0 3.6-1.5 6-4.5s3.6-4.5 6-4.5h2.5"/><path d="m18 5 2.5 2.5L18 10"/><path d="m18 14 2.5 2.5L18 19"/></svg><span>${bilingual('随机播放','Shuffle')}</span>`;
      actions.append(playBtn,shuffleBtn);
      head.append(copy,actions);
      detail.appendChild(head);

      const rowButtons=[];
      const playAll=()=>{
        if(!tracks.length)return;
        if(isEn)rowButtons[0]?.click();
        else playChartRows(tracks,0);
      };
      const shuffleAll=()=>{
        if(!tracks.length)return;
        if(isEn)rowButtons[Math.floor(Math.random()*rowButtons.length)]?.click();
        else playChartRows(tracks,0,true);
      };
      playBtn.addEventListener('click',playAll);
      shuffleBtn.addEventListener('click',shuffleAll);

      if(tracks.length){
        const list=document.createElement('div');
        list.className='chart-list';
        tracks.slice(0,50).forEach((row,index)=>{
          const trackUid=isEn?`apple-${row.id}`:`netease-${row.id}`;
          const rowEl=document.createElement('button');
          rowEl.type='button';
          rowEl.className='chart-row ripple-target';
          rowEl.dataset.trackUid=trackUid;
          rowEl.dataset.trackTitle=row.title||'';
          rowEl.dataset.trackArtist=row.artist||'';
          if(rowMatchesCurrent(trackUid,row.title,row.artist))rowEl.classList.add('playing');

          const rank=document.createElement('span');
          rank.className='chart-row-rank'+(index<3?' is-top':'');
          rank.textContent=String(index+1).padStart(2,'0');

          const coverEl=document.createElement('span');
          coverEl.className='chart-row-cover';
          const cover=coverUrlFor(row.cover,120);
          if(cover){
            const img=document.createElement('img');
            img.src=cover;
            img.alt='';
            img.loading='lazy';
            img.decoding='async';
            img.referrerPolicy='no-referrer';
            img.onerror=()=>{img.remove();coverEl.innerHTML=ICONS.note;};
            coverEl.appendChild(img);
          }else coverEl.innerHTML=ICONS.note;

          const rowCopy=document.createElement('span');
          rowCopy.className='chart-row-copy';
          const rowTitle=document.createElement('strong');
          rowTitle.textContent=row.title||bilingual('未知歌曲','Unknown song');
          const rowArtist=document.createElement('span');
          rowArtist.textContent=row.artist||'';
          rowCopy.append(rowTitle,rowArtist);

          const mark=document.createElement('span');
          mark.className='chart-row-play discovery-play-mark';
          mark.innerHTML=playIcon(rowMatchesCurrent(trackUid,row.title,row.artist));

          rowEl.append(rank,coverEl,rowCopy,mark);
          rowEl.addEventListener('click',async()=>{
            if(rowMatchesCurrent(trackUid,row.title,row.artist)){dom.audio.pause();return;}
            if(isEn){
              const played=await playHistoryTrack({title:row.title,artist:row.artist,cover:row.cover});
              if(played?.uid){rowEl.dataset.trackUid=played.uid;updatePlayMarks();}
              return;
            }
            playChartRows(tracks,index);
          });
          list.appendChild(rowEl);
          rowButtons.push(rowEl);
        });
        detail.appendChild(list);
      }else{
        const status=document.createElement('div');
        status.className='chart-status'+(toplistFailed[cacheKey]?' is-error':' is-loading');
        status.textContent=toplistFailed[cacheKey]
          ?bilingual('榜单每日 02:00 更新，稍后再来看看','Charts update daily at 02:00. Check back soon.')
          :bilingual('正在获取…','Loading…');
        detail.appendChild(status);
        if(!toplistFailed[cacheKey])loadToplist(chart.key);
      }
      return detail;
    }

    // ===================== 发现页：推荐歌曲 / 推荐歌手 =====================

    async function loadRecommendations(){
      if(recommendLoading)return;
      recommendLoading=true;
      try{
        const response=await fetchWithTimeout(`/api/recommend?lang=${uiLang()}`,{},10000);
        if(response.ok){
          const data=await response.json();
          const tracks=(Array.isArray(data?.tracks)?data.tracks:[]).filter(item=>item&&item.title);
          // 英文界面兜底过滤中文曲目，避免服务端历史数据混入。
          const visibleTracks=uiLang()==='en'
            ?tracks.filter(item=>!/[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/.test(`${item.title||''}${item.artist||''}`))
            :tracks;
          recommendCache={
            tracks:visibleTracks,
            basis:String(data?.basis||''),
            at:Date.now()
          };
          recommendFailed=false;
        }else{
          recommendFailed=true;
        }
      }catch(error){
        recommendFailed=true;
        console.warn('load recommendations failed',error);
      }finally{
        recommendLoading=false;
      }
      if(!state.searchKeyword&&!state.searchInProgress)renderMiniSearchList();
    }

    // 推荐卡缺封面时用 QQ 封面接口补（默认推荐只带歌名+歌手，播放走 QQ源）。
    const recommendCoverLookups=new Map();
    function fillRecommendedCover(art,track){
      const key=`${track.title||''}|${track.artist||''}`;
      if(!key||key==='|')return;
      const apply=(cover)=>{
        if(!cover)return;
        recommendCoverLookups.set(key,cover);
        const img=document.createElement('img');
        img.src=coverUrlFor(cover,120);img.alt='';img.referrerPolicy='no-referrer';
        img.loading='lazy';img.decoding='async';
        art.classList.remove('no-img');
        art.textContent='';
        art.appendChild(img);
      };
      const cached=recommendCoverLookups.get(key);
      if(cached){apply(cached);return;}
      const params=new URLSearchParams({action:'cover_lookup',title:track.title||'',artist:track.artist||''});
      fetchWithTimeout(`/api/music?${params}`,{},12000)
        .then(response=>response.json())
        .then(json=>apply(json?.data?.cover||''))
        .catch(()=>{});
    }

    function buildRecommendedCards(tracks){
      const row=document.createElement('div');
      row.className='discovery-recommended-row';
      (tracks||[]).slice(0,8).forEach((t,index)=>{
        const card=document.createElement('button');
        card.type='button';
        card.className='discovery-podium-card ripple-target';
        const art=document.createElement('span');
        art.className='discovery-podium-art';
        const cover=coverUrlFor(t.cover,120);
        if(cover){
          const img=document.createElement('img');
          img.src=cover;img.alt='';img.referrerPolicy='no-referrer';img.decoding='async';
          img.loading=index<4?'eager':'lazy';
          if(index<4)img.fetchPriority='high';
          img.onerror=()=>{img.remove();art.classList.add('no-img');art.textContent=String(index+1);};
          art.appendChild(img);
        }else{
          art.classList.add('no-img');
          art.textContent=String(index+1);
          fillRecommendedCover(art,t);
        }
        const rank=document.createElement('b');
        rank.className='discovery-podium-rank';
        rank.textContent=String(index+1);
        art.appendChild(rank);
        const copy=document.createElement('span');
        copy.className='discovery-podium-copy';
        const title=document.createElement('strong');title.textContent=t.title||'未知歌曲';
        copy.append(title);
        card.append(art,copy);
        card.dataset.trackUid=t.track_uid||'';
        card.addEventListener('click',()=>{
          if(rowMatchesCurrent(t.track_uid||'',t.title,t.artist)){dom.audio.pause();return;}
          playHistoryTrack(t);
        });
        row.appendChild(card);
      });
      return row;
    }

    function buildRecommendedSection(){
      const section=document.createElement('div');
      section.className='discovery-recommended';
      const head=document.createElement('div');
      head.className='discovery-toplist-head';
      const headTitle=document.createElement('div');
      headTitle.className='discovery-section-head';
      headTitle.textContent='推荐歌曲';
      head.appendChild(headTitle);
      const more=document.createElement('button');
      more.type='button';
      more.className='discovery-history-clear';
      more.textContent='查看榜单';
      more.addEventListener('click',()=>{
        if(window.matchMedia('(max-width: 760px)').matches)setMobileView('toplist');
        else setDesktopView('toplist');
      });
      head.appendChild(more);
      section.appendChild(head);

      const fresh=recommendCache.at>0&&Date.now()-recommendCache.at<RECOMMEND_TTL?recommendCache:null;
      if(fresh&&fresh.tracks.length){
        section.appendChild(buildRecommendedCards(fresh.tracks));
        return section;
      }
      // 推荐数据未就绪：先用热榜兜底展示，数据到达后自动重绘。
      const chart=cachedToplist('hot');
      if(chart&&chart.length){
        const isEn=uiLang()==='en';
        section.appendChild(buildRecommendedCards(chart.slice(0,8).map(row=>({
          track_uid:isEn?'':`netease-${row.id}`,
          title:row.title,
          artist:row.artist,
          source:isEn?'':'netease',
          cover:row.cover
        }))));
        if(!recommendLoading)loadRecommendations();
        return section;
      }
      const status=document.createElement('div');
      status.className='discovery-toplist-status'+(recommendFailed?' is-error':' is-loading');
      status.textContent=recommendFailed?'推荐每日更新，稍后再来看看':'正在准备推荐…';
      section.appendChild(status);
      if(!recommendLoading&&!recommendFailed)loadRecommendations();
      return section;
    }

    function buildRecommendedArtistsSection(){
      const section=document.createElement('div');
      section.className='discovery-artists';
      const head=document.createElement('div');
      head.className='discovery-toplist-head';
      const headTitle=document.createElement('div');
      headTitle.className='discovery-section-head';
      headTitle.textContent='推荐歌手';
      head.appendChild(headTitle);
      section.appendChild(head);
      const row=document.createElement('div');
      row.className='discovery-artist-row';
      popularArtists().forEach(artist=>{
        const name=artist.name;
        const card=document.createElement('button');
        card.type='button';
        card.className='discovery-artist-card ripple-target';
        const avatar=document.createElement('span');
        avatar.className='discovery-artist-avatar';
        const cover=coverUrlFor(artist.avatar,96);
        if(cover){
          const img=document.createElement('img');
          img.src=cover;img.alt='';img.referrerPolicy='no-referrer';img.loading='lazy';img.decoding='async';
          img.onerror=()=>{img.remove();avatar.textContent=name.slice(0,1);};
          avatar.appendChild(img);
        }else avatar.textContent=name.slice(0,1);
        const label=document.createElement('span');
        label.className='discovery-artist-name';
        label.textContent=name;
        card.append(avatar,label);
        card.addEventListener('click',()=>{
          dom.searchInput.value=name;
          state.searchKeyword=name;
          state.noMoreResults=false;
          searchAllSources(true);
        });
        row.appendChild(card);
      });
      section.appendChild(row);
      return section;
    }

    // 播放历史/推荐里的歌：网易按 ID 精确播放；其它来源用歌名+歌手匹配 QQ源，再兜底搜索。
    async function playHistoryTrack(entry){
      if(!entry)return;
      const uid=String(entry.track_uid||entry.uid||'');
      const title=entry.title||'';
      const artist=entry.artist||'';
      const id=/^netease-(\d+)$/.exec(uid)?.[1];
      if(id){
        playNeteaseTrack(id,title,artist,entry.cover);
        return;
      }
      const track=(await matchApicxTrack('kuwo',title,artist))
        ||(await matchApicxTrack('migu',title,artist))
        ||(await matchJooxTrack(title,artist));
      if(track){
        track.cover=entry.cover||track.cover||null;
        state.trackMap.set(track.uid,track);
        playTrack(track,{type:'search',index:-1,playlistId:null});
        return track;
      }
      const keyword=`${title} ${artist}`.trim();
      if(!keyword)return;
      dom.searchInput.value=keyword;
      state.searchKeyword=keyword;
      state.noMoreResults=false;
      searchAllSources(true);
    }

    async function matchJooxTrack(title,artist){
      const query=`${title||''} ${artist||''}`.trim();
      if(!query)return null;
      try{
        const response=await fetchWithTimeout(`/api/music?action=joox_search&q=${encodeURIComponent(query)}&limit=20`,{},12000);
        const json=await response.json();
        const candidates=Array.isArray(json?.data)?json.data:[];
        const matched=candidates
          .filter(item=>item&&item.songmid)
          .map(item=>({item,score:scoreMatchedTrackCandidate({title,artist},item)}))
          .sort((a,b)=>b.score-a.score)[0];
        if(!matched||matched.score<45)return null;
        const it=matched.item;
        const mid=String(it.songmid);
        return {
          uid:`qq-${mid}`,
          source:'qq',
          keyword:query,
          qqSearchKey:query,
          jooxIndex:Number(it.index)||1,
          qqIndex:Number(it.index)||1,
          qqId:mid,
          songid:String(it.songid||mid),
          songMid:mid,
          mediaMid:mid,
          title:it.title||title||'',
          artist:it.artist||artist||'',
          album:'',
          cover:null,
          duration:Number(it.duration)||0,
          audioUrl:null,
          lrc:null,
          lrcUrl:null,
          detailsLoaded:false,
          quality:null,
          qualityLabel:null,
          qqQualityText:null,
          pay:null,
          resolverSource:'joox'
        };
      }catch(error){
        console.warn('joox match failed',error);
        return null;
      }
    }

    // 试听替换用：在酷我 / 咪咕里按歌名+歌手匹配同一首。
    async function matchApicxTrack(source, title, artist){
      const query=`${title||''} ${artist||''}`.trim();
      if(!query)return null;
      const action=source==='kuwo'?'kuwo_search':'migu_search';
      try{
        const response=await fetchWithTimeout(`/api/music?action=${action}&q=${encodeURIComponent(query)}&limit=20`,{},12000);
        const json=await response.json();
        const candidates=Array.isArray(json?.data)?json.data:[];
        const matched=candidates
          .filter(item=>item&&item.title)
          .map(item=>({item,score:scoreMatchedTrackCandidate({title,artist},item)}))
          .sort((a,b)=>b.score-a.score)[0];
        if(!matched||matched.score<45)return null;
        const it=matched.item;
        const index=Number(it.index)||1;
        const playQuery=`${it.title||title||''} ${it.artist||artist||''}`.trim();
        const audioParams={action:`${source}_audio`,q:playQuery};
        if(it.title)audioParams.title=it.title;
        if(it.artist)audioParams.artist=it.artist;
        const lrcParams={action:`${source}_lyric`,q:playQuery};
        if(it.title)lrcParams.title=it.title;
        if(it.artist)lrcParams.artist=it.artist;
        const audioUrl=`/api/music?${new URLSearchParams(audioParams)}`;
        return {
          uid:`${source}-${it.songid||index}-${normalizeMusicMatchText(it.title)}`,
          source,
          keyword:query,
          apicxSearchKey:playQuery,
          songid:String(it.songid||''),
          title:it.title||title||'',
          artist:it.artist||artist||'',
          album:it.album||'',
          cover:it.cover||null,
          duration:Number(it.duration)||0,
          audioUrl,
          audioCandidates:[audioUrl],
          lrc:null,
          lrcUrl:`/api/music?${new URLSearchParams(lrcParams)}`,
          detailsLoaded:false,
          quality:null,
          qualityLabel:null,
          playbackSource:source
        };
      }catch(error){
        console.warn(source+' match failed',error);
        return null;
      }
    }

    function renderMiniSearchList(){
      const wrap=dom.searchMiniList;
      wrap.innerHTML='';
      const out=getInterleavedSearchList();
      if(!out.length){
        if(state.searchInProgress){
          const loading=document.createElement('div');
          loading.className='search-empty-state search-loading-state';
          const spinner=document.createElement('div');
          spinner.className='search-loading-spinner';
          spinner.setAttribute('aria-hidden','true');
          const copy=document.createElement('span');
          copy.textContent='正在搜索…';
          loading.append(spinner,copy);
          wrap.appendChild(loading);
          return;
        }
        wrap.appendChild(state.searchKeyword?buildNoResultEmpty():buildDiscoveryBlock());
        return;
      }
      out.forEach((track,i)=>{
        const item=document.createElement('div');
        item.className='search-mini-item ripple-target';
        item.dataset.trackUid=track.uid;
        if(state.currentTrack?.uid===track.uid)item.classList.add('playing');
        if(state.selectedSearchUids.has(track.uid))item.classList.add('batch-selected');

        const selectControl=document.createElement('input');
        selectControl.type='checkbox';
        selectControl.className='mini-select-control';
        selectControl.checked=state.selectedSearchUids.has(track.uid);
        selectControl.setAttribute('aria-label',track.title||'');
        selectControl.addEventListener('click',event=>event.stopPropagation());
        selectControl.addEventListener('change',()=>{
          toggleSearchTrackSelection(track.uid);
          item.classList.toggle('batch-selected',selectControl.checked);
        });
        item.appendChild(selectControl);

        const cover=document.createElement('div');
        cover.className='mini-cover';
        const coverSrc=coverUrlFor(track.cover,96);
        if(coverSrc){
          const img=document.createElement('img');
          img.src=coverSrc;
          img.alt='';
          img.loading='lazy';
          img.decoding='async';
          img.referrerPolicy='no-referrer';
          img.onerror=()=>{
            img.remove();
            cover.classList.add('is-empty');
            const note=document.createElement('span');
            note.className='mini-cover-note';
            note.innerHTML=ICONS.note;
            cover.prepend(note);
          };
          cover.appendChild(img);
        }else{
          cover.classList.add('is-empty');
          const note=document.createElement('span');
          note.className='mini-cover-note';
          note.innerHTML=ICONS.note;
          cover.appendChild(note);
        }
        const coverPlay=document.createElement('span');
        coverPlay.className='mini-cover-play';
        coverPlay.innerHTML=playIcon(isCurrentPlaying(track));
        cover.appendChild(coverPlay);
        item.appendChild(cover);

        const meta=document.createElement('div');
      meta.className='track-meta-main';
        meta.className='mini-meta-main';
        const titleRow=document.createElement('div');
        titleRow.className='mini-title-row';
        const tt=document.createElement('div');
        tt.className='mini-title'; tt.textContent=track.title||'Unknown';
        titleRow.appendChild(tt);
        if(track.qualityLabel){
          const quality=document.createElement('span');
          quality.className='mini-quality';
          quality.textContent=track.qualityLabel;
          titleRow.appendChild(quality);
        }
        const ar=document.createElement('div');
        ar.className='mini-artist';
        ar.textContent=[track.artist,track.album].filter(Boolean).join(' · ');
        meta.appendChild(titleRow);meta.appendChild(ar);

        const right=document.createElement('div');
        right.className='mini-right';
        const queueBtn=document.createElement('button');
        queueBtn.type='button';
        queueBtn.className='btn btn-ghost btn-icon queue-add-btn mini-queue ripple-target';
        queueBtn.innerHTML=ICONS.queue;
        queueBtn.title=t('queueAdd');
        queueBtn.setAttribute('aria-label',t('queueAdd'));
        queueBtn.addEventListener('click',event=>{
          event.stopPropagation();
          addToPlayQueue(track);
        });
        right.appendChild(queueBtn);
        const badge=document.createElement('div');
        badge.className='mini-badge'; badge.textContent=String(i+1).padStart(2,'0');
        right.appendChild(badge);
        item.appendChild(meta);item.appendChild(right);
        item.addEventListener('click',()=>{
          if(isCurrentPlaying(track)){dom.audio.pause();return;}
          const visible=getInterleavedSearchList();
          const idx=visible.findIndex(x=>x.uid===track.uid);
          playFromList('search',idx);
        });
        wrap.appendChild(item);
      });
    }

    function updatePlaylistInfoLabel(){
      if(!dom.playlistInfo)return;
      const tab=document.querySelector('.playlist-tab.active')?.dataset.tab||'results';
      if(tab==='results'){
        dom.playlistInfo.style.display='';
        dom.playlistInfo.textContent = t('playlistInfoResults');
      }
      else if(tab==='favorites'){
        if(isDesktopLibraryWorkspace()){
          dom.playlistInfo.style.display='none';
          dom.playlistInfo.textContent='';
          return;
        }
        dom.playlistInfo.style.display='';
        dom.playlistInfo.textContent = t('playlistInfoFavorites');
      }
      else {
        const selectedId=state.mobilePlaylistDetailId||getSelectedPlaylistId();
        const pl=state.playlists.find(p=>p.id===selectedId);
        const showMobileCount=Boolean(pl&&window.matchMedia('(max-width: 760px)').matches&&state.mobilePlaylistDetailId);
        dom.playlistInfo.style.display=showMobileCount?'':'none';
        dom.playlistInfo.textContent = showMobileCount
          ? (`${pl.tracks.length} 首歌曲`)
          : '';
      }
    }

    function updatePlaymodeVisibility(){
      const activeTab=document.querySelector('.playlist-tab.active')?.dataset.tab||'results';
      dom.playlistPanel?.querySelector('.playmode-row')?.classList.toggle('is-hidden',activeTab!=='results');
      if(dom.clearQueueBtn){
        dom.clearQueueBtn.classList.toggle('is-hidden',activeTab!=='results');
        dom.clearQueueBtn.disabled=state.playQueue.length===0;
      }
    }

    function isMobileLibraryView(){
      return window.matchMedia('(max-width: 760px)').matches&&document.body.dataset.mobileView==='me';
    }

    function isDesktopLibraryWorkspace(){
      return window.matchMedia('(min-width: 761px)').matches
        && (document.body.dataset.desktopView==='me' || dom.workspaceContent?.classList.contains('workspace-library-only'));
    }

    // 歌单封面自动取第一首歌的封面；空歌单或无封面回退歌单名首字母。
    function buildPlaylistCardArt(playlist,className='playlist-card-art'){
      const art=document.createElement('span');
      art.className=className;
      const cover=playlist.tracks?.[0]?.cover||'';
      if(cover){
        const img=document.createElement('img');
        img.src=coverUrlFor(cover,120);img.alt='';img.referrerPolicy='no-referrer';
        img.loading='lazy';img.decoding='async';
        img.onerror=()=>{img.remove();art.textContent=(playlist.name||'P').slice(0,1).toUpperCase();};
        art.appendChild(img);
      }else art.textContent=(playlist.name||'P').slice(0,1).toUpperCase();
      return art;
    }

    function appendPlaylistCardCopy(card,playlist){
      const copy=document.createElement('span');
      copy.className='playlist-card-copy';
      const name=document.createElement('strong');
      name.textContent=playlist.name;
      copy.appendChild(name);
      if(playlist.desc){
        const desc=document.createElement('small');
        desc.className='playlist-card-desc';
        desc.textContent=playlist.desc;
        copy.appendChild(desc);
      }
      card.appendChild(copy);
      return copy;
    }

    function renderDesktopPlaylistOverview(){
      const wrap=dom.playlistList;
      const toolbar=document.createElement('div');
      toolbar.className='desktop-playlist-toolbar';
      const headCopy=document.createElement('div');
      headCopy.className='desktop-playlist-toolbar-copy';
      const eyebrow=document.createElement('span');
      eyebrow.className='library-eyebrow';
      eyebrow.textContent='PLAYLISTS';
      const heading=document.createElement('h2');
      heading.className='library-heading';
      heading.textContent=bilingual('我的歌单','Playlists');
      const sub=document.createElement('p');
      sub.className='library-sub';
      sub.textContent=bilingual(`共 ${state.playlists.length} 个自建与导入歌单`,`${state.playlists.length} playlist(s)`);
      headCopy.append(eyebrow,heading,sub);

      const actions=document.createElement('div');
      actions.className='desktop-playlist-toolbar-actions';
      const createBtn=document.createElement('button');
      createBtn.type='button';
      createBtn.className='btn ripple-target';
      createBtn.textContent=t('newPlaylist');
      createBtn.addEventListener('click',()=>openPlaylistModal());
      const importBtn=document.createElement('button');
      importBtn.type='button';
      importBtn.className='btn btn-secondary ripple-target';
      importBtn.textContent=t('importPlaylist');
      importBtn.addEventListener('click',()=>dom.importPlaylistBtn?.click());
      actions.append(createBtn,importBtn);
      toolbar.append(headCopy,actions);
      wrap.appendChild(toolbar);

      if(!state.playlists.length){
        wrap.classList.add('is-empty');
        renderLibraryEmptyState('playlists');
        return;
      }
      const list=document.createElement('div');
      list.className='desktop-playlist-overview';
      state.playlists.forEach(playlist=>{
        const card=document.createElement('button');
        card.type='button';
        card.className='desktop-playlist-card ripple-target';
        card.appendChild(buildPlaylistCardArt(playlist));
        appendPlaylistCardCopy(card,playlist);
        const count=document.createElement('span');
        count.className='playlist-card-count';
        count.textContent=bilingual(`${playlist.tracks.length} 首歌曲`,`${playlist.tracks.length} songs`);
        card.appendChild(count);
        card.addEventListener('click',()=>{
          workspaceDesktopPlaylistId=playlist.id;
          state.playContext.type='playlist';
          state.playContext.playlistId=playlist.id;
          renderPlaylistList();
        });
        list.appendChild(card);
      });
      wrap.appendChild(list);
    }

    function syncMobilePlaylistPage(){
      const activeTab=document.querySelector('.playlist-tab.active')?.dataset.tab||'results';
      updatePlaymodeVisibility();
      const detail=activeTab==='playlists'&&isMobileLibraryView()
        ? state.playlists.find(pl=>pl.id===state.mobilePlaylistDetailId)
        : null;
      const overview=activeTab==='playlists'&&isMobileLibraryView()&&!detail;
      dom.playlistPanel.classList.toggle('mobile-playlist-detail',Boolean(detail));
      dom.playlistPanel.classList.toggle('mobile-playlist-overview',overview);
      if(dom.mobilePlaylistDelete)dom.mobilePlaylistDelete.disabled=!detail;
    }

    function openMobilePlaylistDetail(playlistId){
      const playlist=state.playlists.find(pl=>pl.id===playlistId);
      if(!playlist)return;
      state.mobilePlaylistDetailId=playlist.id;
      state.playContext.type='playlist';
      state.playContext.playlistId=playlist.id;
      renderPlaylistList();
    }

    function closeMobilePlaylistDetail(){
      state.mobilePlaylistDetailId=null;
      renderPlaylistList();
    }

    function renderMobilePlaylistOverview(){
      const toolbar=document.createElement('div');
      toolbar.className='mobile-playlist-toolbar';
      const create=document.createElement('button');
      create.type='button';create.className='btn mobile-playlist-create ripple-target';
      create.textContent=t('libraryCreateAction');
      create.addEventListener('click',()=>openPlaylistModal());
      const editBtn=document.createElement('button');
      editBtn.type='button';editBtn.className='btn btn-ghost mobile-playlist-tool ripple-target';
      editBtn.textContent='编辑';
      editBtn.addEventListener('click',()=>{
        const pl=state.playlists.find(item=>item.id===getSelectedPlaylistId());
        if(!pl){showToast(t('toastNeedPlaylistSelected'));return;}
        openPlaylistModal(pl);
      });
      const importBtn=document.createElement('button');
      importBtn.type='button';importBtn.className='btn btn-ghost mobile-playlist-tool ripple-target';
      importBtn.title=t('importPlaylist');importBtn.setAttribute('aria-label',t('importPlaylist'));importBtn.textContent=t('mobileImportAction');
      importBtn.addEventListener('click',()=>dom.importPlaylistBtn.click());
      const exportBtn=document.createElement('button');
      exportBtn.type='button';exportBtn.className='btn btn-ghost mobile-playlist-tool ripple-target';
      exportBtn.title=t('exportPlaylist');exportBtn.setAttribute('aria-label',t('exportPlaylist'));exportBtn.textContent=t('mobileExportAction');
      exportBtn.addEventListener('click',()=>dom.exportPlaylistBtn.click());
      const offlineBtn=document.createElement('button');
      offlineBtn.type='button';offlineBtn.className='btn btn-ghost mobile-playlist-tool ripple-target';
      offlineBtn.textContent=bilingual('离线','Offline');
      offlineBtn.title=bilingual('离线歌曲','Offline songs');
      offlineBtn.setAttribute('aria-label',offlineBtn.title);
      offlineBtn.addEventListener('click',openOfflinePage);
      const shareBtn=document.createElement('button');
      shareBtn.type='button';shareBtn.className='btn btn-ghost mobile-playlist-tool ripple-target';
      shareBtn.textContent='分享';
      shareBtn.addEventListener('click',shareCurrentPlaylist);
      toolbar.appendChild(create);
      if(state.playlists.length){
        toolbar.appendChild(editBtn);
        toolbar.appendChild(shareBtn);
      }
      toolbar.appendChild(importBtn);
      if(state.playlists.length)toolbar.appendChild(exportBtn);
      toolbar.appendChild(offlineBtn);
      dom.playlistList.appendChild(toolbar);

      if(!state.playlists.length){
        dom.playlistList.classList.add('is-empty');
        renderLibraryEmptyState('playlists');
        return;
      }

      const cards=document.createElement('div');
      cards.className='mobile-playlist-cards';
      state.playlists.forEach((playlist,index)=>{
        const card=document.createElement('button');
        card.type='button';card.className='mobile-playlist-card ripple-target';
        card.appendChild(buildPlaylistCardArt(playlist,'mobile-playlist-card-art playlist-card-art'));
        const copy=document.createElement('span');
        const name=document.createElement('strong');
        const count=document.createElement('small');
        name.textContent=playlist.name;
        count.textContent=`${playlist.tracks.length} 首歌曲`;
        const arrow=document.createElement('b');arrow.setAttribute('aria-hidden','true');arrow.textContent='\u203A';
        copy.appendChild(name);copy.appendChild(count);
        if(playlist.desc){
          const desc=document.createElement('small');
          desc.className='playlist-card-desc';
          desc.textContent=playlist.desc;
          copy.appendChild(desc);
        }
        card.appendChild(copy);card.appendChild(arrow);
        card.addEventListener('click',()=>openMobilePlaylistDetail(playlist.id));
        cards.appendChild(card);
      });
      dom.playlistList.appendChild(cards);
    }

    function renderLibraryEmptyState(activeTab){
      const empty=document.createElement('div');
      empty.className='library-empty-state';
      empty.setAttribute('role','status');

      const icon=document.createElement('div');
      icon.className='library-empty-icon';
      icon.setAttribute('aria-hidden','true');
      icon.textContent=activeTab==='favorites'?'\u2661':'+';

      const copy=document.createElement('div');
      copy.className='library-empty-copy';
      const title=document.createElement('strong');
      const description=document.createElement('span');
      const action=document.createElement('button');
      action.type='button';
      action.className='btn library-empty-action ripple-target';

      if(!state.isAuthenticated){
        title.textContent=t('libraryLoginTitle');
        description.textContent=t('libraryLoginDescription');
        action.textContent=t('libraryLoginAction');
        action.addEventListener('click',()=>openLoginModal());
      }else if(activeTab==='favorites'){
        title.textContent=t('libraryEmptyFavoritesTitle');
        description.textContent=t('libraryEmptyFavoritesDescription');
        action.textContent=t('libraryBrowseAction');
        action.addEventListener('click',()=>{
          if(window.matchMedia('(max-width: 760px)').matches)setMobileView('search');
          else setDesktopView('search');
        });
      }else{
        title.textContent=t('libraryEmptyPlaylistsTitle');
        description.textContent=t('libraryEmptyPlaylistsDescription');
        action.textContent=t('libraryCreateAction');
        action.addEventListener('click',()=>openPlaylistModal());
      }

      copy.appendChild(title);
      copy.appendChild(description);
      empty.appendChild(icon);
      empty.appendChild(copy);
      empty.appendChild(action);
      dom.playlistList.appendChild(empty);
    }

    function renderPlaylistList(){
      const wrap=dom.playlistList;
      wrap.innerHTML='';
      wrap.classList.remove('is-empty');
      const activeTab=document.querySelector('.playlist-tab.active')?.dataset.tab||'results';
      const mobileLibrary=isMobileLibraryView();
      const desktopLibrary=isDesktopLibraryWorkspace();
      const sleepView=$('playlist-sleep-view');
      const offlineView=$('playlist-offline-view');
      if(sleepView)sleepView.hidden=activeTab!=='sleep';
      if(offlineView)offlineView.hidden=activeTab!=='offline';
      if(activeTab==='sleep'||activeTab==='offline'){
        wrap.hidden=true;
        dom.accountProfileView.hidden=true;
        const bar=dom.playlistPanel.querySelector('.playlist-bar');
        if(bar)bar.hidden=true;
        if(dom.playlistSelectRow)dom.playlistSelectRow.style.display='none';
        if(dom.playlistSelectTools)dom.playlistSelectTools.style.display='none';
        if(activeTab==='sleep')updateSleepTimerUI();
        else renderOfflineManager();
        return;
      }
      wrap.hidden=false;
      const playlistBar=dom.playlistPanel.querySelector('.playlist-bar');
      if(playlistBar)playlistBar.hidden=false;
      if(!state.isAuthenticated && activeTab!=='results'){
        dom.playlistList.hidden=false;
        dom.accountProfileView.hidden=true;
        if(dom.playlistSelectRow)dom.playlistSelectRow.style.display='none';
        if(dom.playlistSelectTools)dom.playlistSelectTools.style.display='none';
        if(dom.playlistInfo)dom.playlistInfo.style.display='none';
        wrap.classList.add('is-empty');
        renderLibraryEmptyState(activeTab==='profile'?'favorites':activeTab);
        return;
      }
      let list=[];
      if(activeTab==='profile'){
        dom.playlistList.hidden=true;
        dom.playlistPanel.querySelector('.playlist-bar').hidden=true;
        dom.accountProfileView.hidden=false;
        return;
      }
      dom.playlistList.hidden=false;
      if(activeTab==='results'){
        list=state.playQueue;
        dom.playlistSelectRow?.style && (dom.playlistSelectRow.style.display='none');
        dom.playlistSelectTools?.style && (dom.playlistSelectTools.style.display='none');
      }else if(activeTab==='favorites'){
        list=state.favorites;
        dom.playlistSelectRow?.style && (dom.playlistSelectRow.style.display='none');
        dom.playlistSelectTools?.style && (dom.playlistSelectTools.style.display='none');
      }else{
        renderPlaylistOptions();
        if(desktopLibrary){
          if(!workspaceDesktopPlaylistId){
            dom.playlistSelectRow?.style && (dom.playlistSelectRow.style.display='none');
            dom.playlistSelectTools?.style && (dom.playlistSelectTools.style.display='none');
            if(dom.playlistInfo)dom.playlistInfo.style.display='none';
            renderDesktopPlaylistOverview();
            return;
          }
          dom.playlistSelectRow?.style && (dom.playlistSelectRow.style.display='grid');
          dom.playlistSelectTools?.style && (dom.playlistSelectTools.style.display='flex');
        }else if(mobileLibrary){
          dom.playlistSelectRow?.style && (dom.playlistSelectRow.style.display='none');
          dom.playlistSelectTools?.style && (dom.playlistSelectTools.style.display='none');
          syncMobilePlaylistPage();
          if(!state.mobilePlaylistDetailId){
            updatePlaylistInfoLabel();
            renderMobilePlaylistOverview();
            return;
          }
        }else{
          dom.playlistSelectRow?.style && (dom.playlistSelectRow.style.display='grid');
          dom.playlistSelectTools?.style && (dom.playlistSelectTools.style.display='flex');
        }
        if(!state.playlists.length){
          updatePlaylistInfoLabel();
          wrap.classList.add('is-empty');
          renderLibraryEmptyState(activeTab);
          return;
        }
        const selectedId=desktopLibrary?workspaceDesktopPlaylistId:getSelectedPlaylistId();
        const pl=state.playlists.find(p=>p.id===selectedId)||state.playlists[0];
        if(desktopLibrary)workspaceDesktopPlaylistId=pl.id;
        state.playContext.playlistId=pl.id;
        list=pl.tracks;
      }
      updatePlaylistInfoLabel();
      syncMobilePlaylistPage();

      if(desktopLibrary&&activeTab==='playlists'&&workspaceDesktopPlaylistId){
        const activePl=state.playlists.find(p=>p.id===workspaceDesktopPlaylistId);
        const detailBar=document.createElement('div');
        detailBar.className='desktop-playlist-detail-head';
        const back=document.createElement('button');
        back.type='button';
        back.className='desktop-playlist-back btn btn-ghost ripple-target';
        back.textContent='← 全部歌单';
        back.addEventListener('click',()=>{
          workspaceDesktopPlaylistId=null;
          renderPlaylistList();
        });
        detailBar.appendChild(back);
        if(activePl){
          const info=document.createElement('div');
          info.className='desktop-playlist-detail-meta';
          info.appendChild(buildPlaylistCardArt(activePl,'playlist-card-art desktop-playlist-detail-art'));
          const copy=document.createElement('div');
          copy.className='desktop-playlist-detail-copy';
          const name=document.createElement('h2');
          name.className='library-heading';
          name.textContent=activePl.name;
          const desc=document.createElement('p');
          desc.className='library-sub';
          desc.textContent=[activePl.desc,bilingual(`${activePl.tracks.length} 首歌曲`,`${activePl.tracks.length} songs`)].filter(Boolean).join(' · ');
          copy.append(name,desc);
          info.appendChild(copy);
          const playPl=document.createElement('button');
          playPl.type='button';
          playPl.className='btn ripple-target';
          playPl.disabled=!activePl.tracks.length;
          playPl.innerHTML=`${ICONS.play}<span>${bilingual('播放全部','Play all')}</span>`;
          playPl.addEventListener('click',()=>playFromList('playlist',0,activePl.id));
          detailBar.append(info,playPl);
        }
        wrap.appendChild(detailBar);
      }

      if(activeTab==='results'&&!list.length){
        wrap.classList.add('is-empty');
        const empty=document.createElement('div');
        empty.className='library-empty-state queue-empty-state';
        const icon=document.createElement('div');
        icon.className='library-empty-icon';
        icon.setAttribute('aria-hidden','true');
        icon.textContent='\u266A';
        const copy=document.createElement('div');
        copy.className='library-empty-copy';
        const title=document.createElement('strong');
        const description=document.createElement('span');
        const action=document.createElement('button');
        action.type='button';
        action.className='btn library-empty-action ripple-target';
        if(state.currentTrack){
          title.textContent='队列为空';
          description.textContent=`当前正在播放《${state.currentTrack.title||'未知歌曲'}》。把歌曲加入队列后，可以手动管理接下来的播放顺序。`;
          action.textContent='加入当前歌曲';
          action.addEventListener('click',()=>addToPlayQueue(state.currentTrack));
        }else{
          title.textContent=t('queueEmpty');
          description.textContent='从搜索结果或收藏中把歌曲加入队列。';
          action.textContent='去搜索';
          action.addEventListener('click',()=>{
            if(window.matchMedia('(max-width: 760px)').matches)setMobileView('search');
            else setDesktopView('search');
          });
        }
        copy.appendChild(title);
        copy.appendChild(description);
        empty.appendChild(icon);empty.appendChild(copy);empty.appendChild(action);
        wrap.appendChild(empty);
        return;
      }
      if(activeTab!=='results'&&!list.length){
        wrap.classList.add('is-empty');
        renderLibraryEmptyState(activeTab);
        return;
      }

      if(activeTab==='favorites'&&list.length){
        const favHead=document.createElement('div');
        favHead.className='library-section-hero';
        const favCopy=document.createElement('div');
        favCopy.className='library-section-hero-copy';
        const favEyebrow=document.createElement('span');
        favEyebrow.className='library-eyebrow';
        favEyebrow.textContent='FAVORITES';
        const favTitle=document.createElement('h2');
        favTitle.className='library-heading';
        favTitle.textContent=bilingual('我喜欢的音乐','Favorite Tracks');
        const favSub=document.createElement('p');
        favSub.className='library-sub';
        favSub.textContent=bilingual(`已收藏 ${list.length} 首歌曲`,`${list.length} liked song(s)`);
        favCopy.append(favEyebrow,favTitle,favSub);
        const playAll=document.createElement('button');
        playAll.type='button';
        playAll.className='btn ripple-target';
        playAll.innerHTML=`${ICONS.play}<span>${bilingual('播放全部','Play all')}</span>`;
        playAll.addEventListener('click',()=>playFromList('favorites',0));
        favHead.append(favCopy,playAll);
        wrap.appendChild(favHead);
      }

      list.forEach((track,idx)=>{
        const item=document.createElement('div');
        item.className='track-item ripple-target';
        item.dataset.trackUid=track.uid;
        if(state.currentTrack && state.currentTrack.uid===track.uid) item.classList.add('playing');
        if(activeTab==='results'&&state.selectedSearchUids.has(track.uid)) item.classList.add('batch-selected');

        const index=document.createElement('div');
        index.className='track-index'; index.textContent=String(idx+1).padStart(2,'0');

        const cover=document.createElement('span');
        cover.className='track-cover';
        const coverSrc=coverUrlFor(track.offlineCover||track.cover||'',80);
        if(coverSrc){
          const img=document.createElement('img');
          img.src=coverSrc;
          img.alt='';
          img.loading='lazy';
          img.decoding='async';
          img.referrerPolicy='no-referrer';
          img.onerror=()=>{img.remove();cover.innerHTML=ICONS.note;};
          cover.appendChild(img);
        }else cover.innerHTML=ICONS.note;

        const meta=document.createElement('div');
      meta.className='track-meta-main';
        meta.className='track-meta-main';
        const title=document.createElement('div');
        title.className='track-meta-title'; title.textContent=track.title||'Unknown';
        const sub=document.createElement('div');
        sub.className='track-meta-sub';
        const aSpan=document.createElement('span'); aSpan.textContent=track.artist||'';
        // 音乐源不再对外展示。
        sub.appendChild(aSpan);
        if(track.localAudio||offlineUidFor(track)){
          const offlineMark=document.createElement('span');
          offlineMark.className='offline-mark';
          offlineMark.textContent=bilingual('已下载','Downloaded');
          offlineMark.title=bilingual('已下载到本地，可离线播放','Downloaded — available offline');
          sub.appendChild(offlineMark);
        }
        meta.appendChild(title);meta.appendChild(sub);

        const act=document.createElement('div');
        act.className='track-actions';
        const pBtn=document.createElement('button');
        pBtn.className='btn btn-secondary btn-icon ripple-target';
        pBtn.dataset.playToggle='1';
        pBtn.innerHTML=playIcon(state.currentTrack?.uid===track.uid&&state.isPlaying);
        const fBtn=document.createElement('button');
        fBtn.className='btn btn-secondary btn-icon ripple-target'; fBtn.innerHTML=ICONS.heart;
        if(isFavorite(track)) fBtn.classList.add('btn-fav-active');
        const removeBtn=document.createElement('button');
        removeBtn.className='btn btn-ghost btn-icon ripple-target';
        removeBtn.innerHTML=ICONS.remove;
        removeBtn.title=t('removeFromPlaylist');

        pBtn.addEventListener('click',ev=>{
          ev.stopPropagation();
          if(isCurrentPlaying(track)){dom.audio.pause();return;}
          if(activeTab==='results'){
            const i=state.playQueue.findIndex(x=>x.uid===track.uid);
            playFromList('queue',i);
          }else if(activeTab==='favorites'){
            const i=state.favorites.findIndex(x=>x.uid===track.uid);
            playFromList('favorites',i);
          }else{
            const plId=getSelectedPlaylistId();
            const pl=state.playlists.find(p=>p.id===plId);
            const i=pl?pl.tracks.findIndex(x=>x.uid===track.uid):-1;
            playFromList('playlist',i,plId);
          }
        });
        const queueBtn=document.createElement('button');
        queueBtn.className='btn btn-ghost btn-icon queue-add-btn ripple-target';
        queueBtn.innerHTML=ICONS.queue;
        queueBtn.title=t('queueAdd');
        queueBtn.setAttribute('aria-label',t('queueAdd'));
        queueBtn.addEventListener('click',ev=>{
          ev.stopPropagation();
          addToPlayQueue(track);
        });
        fBtn.addEventListener('click',ev=>{
          ev.stopPropagation();
          if(!requireLibraryAccess())return;
          const i=state.favorites.findIndex(x=>x.uid===track.uid);
          if(i>=0){state.favorites.splice(i,1);showToast(t('toastRemovedFavorite'));}
          else{state.favorites.push(track);showToast(t('toastAddedFavorite'));}
          saveLibraryToStorage();
          renderPlaylistList();
          updateMainFavButton();
        });
        removeBtn.addEventListener('click',ev=>{
          ev.stopPropagation();
          if(activeTab==='results')removeFromPlayQueue(track.uid);
          else removeTrackFromCurrentPlaylist(track.uid);
        });
        act.appendChild(pBtn);
        if(activeTab==='results') act.appendChild(removeBtn);
        else {
          act.appendChild(queueBtn);
          if(activeTab!=='playlists') act.appendChild(fBtn);
          if(activeTab==='playlists') act.appendChild(removeBtn);
        }
        item.append(index,cover,meta,act);
        item.addEventListener('click',()=>pBtn.click());
        wrap.appendChild(item);
      });

      // Do not auto-scroll the right playlist after every re-render.
      // Re-rendering can happen when favoriting/unfavoriting a track; forcing
      // the active track into view at that moment may push the playlist header
      // and controls out of the visible area in some layouts.
    }

    // ===================== 歌单弹窗 =====================

    function openPlaylistModal(pl){
      if(!requireLibraryAccess())return;
      const target=typeof pl==='string'?state.playlists.find(item=>item.id===pl):pl;
      editingPlaylistId=target?target.id:null;
      dom.playlistModal.classList.add('show');
      dom.playlistNameInput.value=target?target.name:'';
      dom.playlistDescInput.value=target?(target.desc||''):'';
      const titleEl=dom.playlistModal.querySelector('[data-i18n="modalNewPlaylistTitle"]');
      if(titleEl)titleEl.textContent=target?'编辑歌单':t('modalNewPlaylistTitle');
      setTimeout(()=>dom.playlistNameInput.focus(),50);
    }
    function closePlaylistModal(){
      dom.playlistModal.classList.remove('show');
      createPlaylistForCurrentTrack=false;
      pendingPlaylistTracks=[];
      editingPlaylistId=null;
    }
    function createPlaylist(){
      if(!requireLibraryAccess())return;
      if(editingPlaylistId){
        const pl=state.playlists.find(item=>item.id===editingPlaylistId);
        closePlaylistModal();
        if(pl){
          const name=dom.playlistNameInput.value.trim();
          pl.name=name||pl.name;
          pl.desc=dom.playlistDescInput.value.trim();
          saveLibraryToStorage();
          renderPlaylistList();
          showToast('歌单已更新');
        }
        return;
      }
      let name=dom.playlistNameInput.value.trim();
      if(!name)name='未命名歌单';
      const id='pl-'+Date.now()+'-'+Math.random().toString(16).slice(2);
      const pl={id,name,desc:dom.playlistDescInput.value.trim(),tracks:[]};
      const shouldSaveCurrent=createPlaylistForCurrentTrack;
      const batchTracks=[...pendingPlaylistTracks];
      const shouldSaveBatch=batchTracks.length>0;
      createPlaylistForCurrentTrack=false;
      pendingPlaylistTracks=[];
      state.playlists.push(pl);
      state.playContext.playlistId=pl.id;
      if(shouldSaveCurrent&&state.currentTrack)pl.tracks.push(state.currentTrack);
      if(shouldSaveBatch){
        const seen=new Set();
        batchTracks.forEach(track=>{
          if(track&&!seen.has(track.uid)){pl.tracks.push(track);seen.add(track.uid);}
        });
      }
      renderPlaylistOptions();
      saveLibraryToStorage();
      closePlaylistModal();
      renderPlaylistList();
      if(shouldSaveBatch){
        state.selectedSearchUids.clear();
        updateBatchToolbar();
        renderMiniSearchList();
        showToast(bilingual(`已加入歌单「${pl.name}」${pl.tracks.length} 首`,`Added ${pl.tracks.length} to “${pl.name}”`),3000);
      }else if(shouldSaveCurrent&&state.currentTrack){
        showToast(bilingual(`已加入歌单「${pl.name}」`,`Added to “${pl.name}”`),3000);
      }else{
        showToast(t('toastPlaylistCreated'));
      }
    }

    // ===================== 背景粒子 & 水波纹 =====================

    // setupParticles 与 setupRipple 已模块化至 ./js/particles.js

    async function accountRequest(url,options={}){
      const response=await fetch(url,{credentials:'same-origin',...options});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||'请求失败，请稍后重试');
      return data;
    }
    function formatListeningTime(seconds){
      const total=Math.max(0,Math.round(Number(seconds)||0));
      if(total<60)return total?bilingual(`${total} 秒`,`${total}s`):'—';
      const totalMinutes=Math.round(total/60);
      const hours=Math.floor(totalMinutes/60);
      const minutes=totalMinutes%60;
      if(hours>0)return minutes?bilingual(`${hours} 小时 ${minutes} 分钟`,`${hours}h ${minutes}m`):bilingual(`${hours} 小时`,`${hours}h`);
      return bilingual(`${minutes} 分钟`,`${minutes}m`);
    }

    // 同一歌手/专辑常有繁简两种写法（周杰伦/周杰倫），展示前按归一化名称合并。
    function mergeRankedRows(rows,keyFn){
      const map=new Map();
      (rows||[]).forEach(row=>{
        const key=keyFn(row)||`${row.title||''}|${row.artist||''}`;
        const existing=map.get(key);
        if(existing){
          existing.plays=Number(existing.plays||0)+Number(row.plays||0);
          existing.seconds=Number(existing.seconds||0)+Number(row.seconds||0);
          if(!existing.cover&&row.cover)existing.cover=row.cover;
        }else{
          map.set(key,{...row,plays:Number(row.plays||0),seconds:Number(row.seconds||0)});
        }
      });
      return [...map.values()].sort((a,b)=>b.plays-a.plays);
    }

    function reportEl(tag,className,text){
      const node=document.createElement(tag);
      if(className)node.className=className;
      if(text!=null)node.textContent=text;
      return node;
    }

    function buildReportHead(title,meta){
      const head=reportEl('div','report-card-head');
      head.appendChild(reportEl('h4','report-card-title',title));
      if(meta)head.appendChild(reportEl('span','report-card-meta',meta));
      return head;
    }

    function renderWeekBars(daily){
      const byDay=new Map((daily||[]).map(row=>[String(row.day),row]));
      const weekLabels=['日','一','二','三','四','五','六'];
      const enLabels=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
      const entries=[];
      for(let offset=6;offset>=0;offset-=1){
        const date=new Date(Date.now()-offset*86400000+8*3600000);
        const key=date.toISOString().slice(0,10);
        entries.push({
          value:Number(byDay.get(key)?.plays||0),
          label:bilingual(`周${weekLabels[date.getUTCDay()]}`,enLabels[date.getUTCDay()]),
          today:offset===0
        });
      }
      const max=Math.max(1,...entries.map(entry=>entry.value));
      const wrap=reportEl('div','report-week');
      entries.forEach(entry=>{
        const col=reportEl('div','report-week-col'+(entry.today?' is-today':''));
        const track=reportEl('div','report-week-track');
        const bar=reportEl('span','report-week-bar');
        bar.style.height=`${Math.max(4,Math.round(entry.value/max*100))}%`;
        track.appendChild(bar);
        col.append(reportEl('span','report-week-value',String(entry.value)),track,reportEl('span','report-week-label',entry.label));
        wrap.appendChild(col);
      });
      return wrap;
    }

    function renderHourBars(hours){
      const labels=[
        bilingual('凌晨','Late night'),
        bilingual('早晨','Morning'),
        bilingual('上午','Late morning'),
        bilingual('下午','Afternoon'),
        bilingual('傍晚','Evening'),
        bilingual('深夜','Night')
      ];
      const counts=new Array(6).fill(0);
      (hours||[]).forEach(row=>{
        const hour=Number(row.hour)||0;
        counts[Math.min(5,Math.floor(hour/4))]+=Number(row.plays)||0;
      });
      const max=Math.max(1,...counts);
      const wrap=reportEl('div','report-hours');
      counts.forEach((count,index)=>{
        const row=reportEl('div','report-hour-row');
        const track=reportEl('div','report-hour-track');
        const fill=reportEl('span','report-hour-fill');
        fill.style.width=`${Math.max(3,Math.round(count/max*100))}%`;
        track.appendChild(fill);
        row.append(reportEl('span','report-hour-label',labels[index]),track,reportEl('span','report-hour-value',String(count)));
        wrap.appendChild(row);
      });
      return wrap;
    }

    function buildReportListCard(title,meta,items,kind){
      const card=reportEl('section','report-card report-list-card');
      card.appendChild(buildReportHead(title,meta));
      const list=reportEl('ol','report-list');
      items.forEach((item,index)=>{
        const li=reportEl('li','report-list-item');
        const rank=reportEl('span','report-rank'+(index<3?` rank-${index+1}`:''),String(index+1));
        let thumb=null;
        if(kind==='track'){
          const cover=coverUrlFor(item.cover,80);
          if(cover){
            thumb=document.createElement('img');
            thumb.className='report-thumb';
            thumb.src=cover;
            thumb.alt='';
            thumb.loading='lazy';
            thumb.referrerPolicy='no-referrer';
          }
        }
        if(!thumb){
          thumb=reportEl('span','report-initial',String((kind==='track'?item.title:item.artist)||'?').slice(0,1));
        }
        const copy=reportEl('span','report-list-copy');
        copy.appendChild(reportEl('strong','report-list-title',kind==='track'?(item.title||bilingual('未知歌曲','Unknown song')):(item.artist||bilingual('未知歌手','Unknown artist'))));
        copy.appendChild(reportEl('span','report-list-sub',kind==='track'?(item.artist||bilingual('未知歌手','Unknown artist')):bilingual('最常收听','Most played')));
        const count=reportEl('span','report-list-count',bilingual(`${Number(item.plays||0)} 次`,`${Number(item.plays||0)} plays`));
        li.append(rank,thumb,copy,count);
        list.appendChild(li);
      });
      card.appendChild(list);
      return card;
    }

    function renderAccountSummary(summary={}){
      lastAccountSummary=summary;
      const target=dom.listeningSummary;
      if(!target)return;
      target.replaceChildren();
      const plays=Number(summary.plays||0);
      if(!plays){
        const empty=reportEl('div','report-empty');
        const icon=reportEl('div','report-empty-icon');
        icon.innerHTML=ICONS.spark;
        empty.append(
          icon,
          reportEl('strong',null,bilingual('还没有听歌记录','No listening history yet')),
          reportEl('span',null,bilingual('播放几首歌后再回来看看，这里会生成你的专属听歌报告。','Play a few songs and your personal listening report will appear here.'))
        );
        target.appendChild(empty);
        return;
      }

      const totalSeconds=Number(summary.totalSeconds||0);
      const hours=totalSeconds/3600;
      const hoursText=hours>=10?String(Math.round(hours)):hours.toFixed(1);
      const unique=Number(summary.uniqueTracks||0);
      const monthPlays=Number(summary.month?.plays||0);
      const discoveries=Number(summary.discoveries||0);

      const report=reportEl('div','report');

      const hero=reportEl('div','report-hero');
      const heroCopy=reportEl('div','report-hero-copy');
      heroCopy.appendChild(reportEl('span','report-eyebrow',bilingual('最近 30 天 · LISTENING REPORT','LAST 30 DAYS · LISTENING REPORT')));
      const metric=reportEl('div','report-hero-metric');
      metric.append(
        reportEl('strong','report-hero-value',hoursText),
        reportEl('span','report-hero-unit',bilingual('小时','hrs'))
      );
      heroCopy.appendChild(metric);
      heroCopy.appendChild(reportEl('p','report-hero-sub',bilingual(
        `共 ${plays.toLocaleString()} 次播放 · ${unique.toLocaleString()} 首歌曲${monthPlays?` · 本月 ${monthPlays.toLocaleString()} 次`:''}`,
        `${plays.toLocaleString()} plays · ${unique.toLocaleString()} songs${monthPlays?` · ${monthPlays.toLocaleString()} this month`:''}`
      )));
      const orb=reportEl('div','report-orb');
      orb.setAttribute('aria-hidden','true');
      orb.innerHTML=ICONS.spark;
      hero.append(heroCopy,orb);
      report.appendChild(hero);

      const stats=reportEl('div','report-stats');
      [
        [plays.toLocaleString(),bilingual('次播放','plays')],
        [formatListeningTime(totalSeconds),bilingual('累计时长','Total time')],
        [unique.toLocaleString(),bilingual('首歌曲','songs')],
        [monthPlays.toLocaleString(),bilingual('本月播放','This month')]
      ].forEach(([value,label],index)=>{
        const card=reportEl('div','report-stat report-stat-'+index);
        card.append(reportEl('strong','report-stat-value',value),reportEl('span','report-stat-label',label));
        stats.appendChild(card);
      });
      report.appendChild(stats);

      if(discoveries>0){
        const discovery=reportEl('div','report-discovery');
        const spark=reportEl('span','report-discovery-icon');
        spark.innerHTML=ICONS.spark;
        discovery.append(spark,reportEl('span',null,bilingual(
          `近 30 天新发现 ${discoveries.toLocaleString()} 首歌`,
          `${discoveries.toLocaleString()} new discoveries in 30 days`
        )));
        report.appendChild(discovery);
      }

      const daily=Array.isArray(summary.daily)?summary.daily:[];
      const hoursData=Array.isArray(summary.hours)?summary.hours:[];
      if(daily.length||hoursData.length){
        const grid=reportEl('div','report-grid');
        if(daily.length){
          const weekTotal=daily.reduce((sum,row)=>sum+(Number(row.plays)||0),0);
          const card=reportEl('section','report-card report-card-week');
          card.appendChild(buildReportHead(
            bilingual('最近 7 天','Last 7 days'),
            bilingual(`${weekTotal} 次播放`,`${weekTotal} plays`)
          ));
          card.appendChild(renderWeekBars(daily));
          grid.appendChild(card);
        }
        if(hoursData.length){
          const card=reportEl('section','report-card report-card-hours');
          card.appendChild(buildReportHead(
            bilingual('听歌时段','Time of day'),
            bilingual('每 4 小时','4-hour blocks')
          ));
          card.appendChild(renderHourBars(hoursData));
          grid.appendChild(card);
        }
        report.appendChild(grid);
      }

      const artists=mergeRankedRows(summary.topArtists||[],item=>normalizeMusicMatchText(item.artist)).slice(0,5);
      const tracks=mergeRankedRows(summary.topTracks||[],item=>`${normalizeMusicMatchText(item.title)}|${normalizeMusicMatchText(item.artist)}`).slice(0,5);
      if(artists.length||tracks.length){
        const lists=reportEl('div','report-grid report-grid-lists');
        if(artists.length)lists.appendChild(buildReportListCard(
          bilingual('最常听歌手','Top artists'),
          bilingual(`${artists.length} 位`,`${artists.length} artists`),
          artists,
          'artist'
        ));
        if(tracks.length)lists.appendChild(buildReportListCard(
          bilingual('最常听歌曲','Top songs'),
          bilingual(`${tracks.length} 首`,`${tracks.length} songs`),
          tracks,
          'track'
        ));
        report.appendChild(lists);
      }

      target.appendChild(report);
    }

    async function loadAccountProfile(){
      if(!state.isAuthenticated){openLoginModal();return;}
      dom.accountProfileView.hidden=false;
      dom.playlistList.hidden=true;
      dom.playlistPanel.querySelector('.playlist-bar').hidden=true;
      dom.accountProfileName.textContent=state.profileName||'我的信息';
      try{
        const [{profile},{summary}]=await Promise.all([accountRequest('/api/profile'),accountRequest('/api/history')]);
        dom.accountProfileId.textContent=`账号：${profile.username} · 收藏 ${state.favorites.length} · 歌单 ${state.playlists.length}`;
        dom.accountDisplayName.value=profile.display_name||profile.username;
        dom.accountAvatarUrl.value=profile.avatar_url||'';
        dom.accountProfileName.textContent=profile.display_name||profile.username;
        dom.accountAvatarPreview.replaceChildren();
        if(profile.avatar_url){const img=document.createElement('img');img.src=profile.avatar_url;img.alt='';img.referrerPolicy='no-referrer';img.onerror=()=>{img.remove();dom.accountAvatarPreview.textContent='H';};dom.accountAvatarPreview.appendChild(img);}
        else dom.accountAvatarPreview.textContent=(profile.display_name||profile.username||'H').slice(0,1);
        renderAccountSummary(summary);
      }catch(error){
        dom.listeningSummary.textContent=error.message;
      }
    }
    function closeAccountProfile(){
      dom.accountProfileView.hidden=true;
      dom.playlistList.hidden=false;
      dom.playlistPanel.querySelector('.playlist-bar').hidden=false;
    }
    async function saveAccountProfile(event){
      event.preventDefault();
      const previousUsername=state.profileName;
      const payload={username:dom.accountDisplayName.value.trim(),displayName:dom.accountDisplayName.value.trim(),avatarUrl:dom.accountAvatarUrl.value.trim()};
      try{
        const result=await accountRequest('/api/profile',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
        if(result.username&&result.username!==previousUsername){
          try{
            const library=localStorage.getItem(getLibraryStorageKey(previousUsername));
            const queue=localStorage.getItem(getPlayQueueStorageKey(previousUsername));
            if(library)localStorage.setItem(getLibraryStorageKey(result.username),library);
            if(queue)localStorage.setItem(getPlayQueueStorageKey(result.username),queue);
          }catch(error){}
          state.profileName=result.username;
        }
        showToast('资料已保存');
        await loadAccountProfile();
      }catch(error){showToast(error.message);}
    }
    async function changeAccountPassword(event){
      event.preventDefault();
      try{
        await accountRequest('/api/password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({currentPassword:dom.accountCurrentPassword.value,newPassword:dom.accountNewPassword.value})});
        dom.accountCurrentPassword.value='';dom.accountNewPassword.value='';showToast('密码已更新');
      }catch(error){showToast(error.message);}
    }
    function recordPlayedTrack(track){
      if(!state.isAuthenticated||!track?.uid)return;
      const audioDuration=Number(dom.audio.duration);
      const duration=Math.round(isFinite(audioDuration)&&audioDuration>0?audioDuration:(Number(track.duration)||0));
      fetch('/api/history',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({uid:track.uid,title:track.title,artist:track.artist||'',source:track.source||'',cover:track.cover||'',album:track.album||'',duration})}).catch(()=>{});
    }

    // ===================== DOM / 事件绑定 =====================

    function setupDOM(){
      dom.searchInput=$('search-input');
      dom.searchBtn=$('search-btn');
      dom.searchStatus=$('search-status');
      dom.searchSelectToggle=$('search-select-toggle');
      dom.searchBatchToolbar=$('search-batch-toolbar');
      dom.searchBatchSelectAll=$('search-batch-select-all');
      dom.searchBatchQueue=$('search-batch-queue');
      dom.searchBatchFavorite=$('search-batch-favorite');
      dom.searchBatchPlaylist=$('search-batch-playlist');
      dom.searchMiniList=$('search-mini-list');

      dom.coverImg=$('cover-img');
      dom.coverWrapper=document.querySelector('.cover-wrapper');
      dom.coverPlaceholder=document.querySelector('.cover-placeholder');
      dom.trackTitle=$('track-title');
      dom.trackArtist=$('track-artist');
      dom.trackSourcePill=$('track-source-pill');
      dom.trackQualityPill=$('track-quality-pill');
      dom.playerStatus=$('player-status');
      dom.playBtn=$('play-btn');
      dom.prevBtn=$('prev-btn');
      dom.nextBtn=$('next-btn');
      dom.favBtn=$('fav-btn');
      dom.saveToPlaylistBtn=$('save-to-playlist-btn');
      dom.queueAddCurrentBtn=$('queue-add-current-btn');
      dom.downloadBtn=$('download-btn');
      dom.offlineSummary=$('offline-summary');
      dom.offlineList=$('offline-list');
      dom.offlineImportBtn=$('offline-import-btn');
      dom.offlineImportInput=$('offline-import-input');
      dom.sleepTimerStatus=$('sleep-timer-status');
      dom.sleepTimerEnd=$('sleep-timer-end');
      dom.sleepTimerStatusWrap=$('sleep-timer-status-wrap');
      dom.sleepTimerOptions=$('sleep-timer-options');
      dom.sleepTimerCancel=$('sleep-timer-cancel');
      dom.sleepCustomForm=$('sleep-custom-form');
      dom.sleepCustomInput=$('sleep-custom-minutes');
      dom.pipLyricsBtn=$('pip-lyrics-btn');
      dom.audio=$('audio');
      dom.currentTime=$('current-time');
      dom.totalTime=$('total-time');
      dom.progressWrapper=$('progress-bar-wrapper');
      dom.progressBar=$('progress-bar');
      dom.progressHandle=$('progress-handle');
      dom.volumeSlider=$('volume-slider');
      dom.lyricsInner=$('lyrics-inner');
      dom.lyricsContainer=document.querySelector('.lyrics-container');
      dom.playerPanel=document.querySelector('.player-panel');
      dom.playerBar=$('player-bar');
      dom.playerBarOpen=$('player-bar-open');
      dom.playerBarCover=$('player-bar-cover');
      dom.playerBarTitle=$('player-bar-title');
      dom.playerBarArtist=$('player-bar-artist');
      dom.playerBarFav=$('player-bar-fav');
      dom.playerBarToggle=$('player-bar-toggle');
      dom.playerBarPrev=$('player-bar-prev');
      dom.playerBarNext=$('player-bar-next');
      dom.playerBarShuffle=$('player-bar-shuffle');
      dom.playerBarRepeat=$('player-bar-repeat');
      dom.playerBarCurrent=$('player-bar-current');
      dom.playerBarTotal=$('player-bar-total');
      dom.playerBarSeek=$('player-bar-seek');
      dom.playerBarSeekFill=$('player-bar-seek-fill');
      dom.playerBarProgressFill=$('player-bar-progress-fill');
      dom.playerBarMute=$('player-bar-mute');
      dom.playerBarVolume=$('player-bar-volume');
      dom.playerBarQueue=$('player-bar-queue');
      dom.playerBarLyrics=$('player-bar-lyrics');
      dom.playerEmptySearch=$('player-empty-search');
      dom.playerEmptyQueue=$('player-empty-queue');
      dom.playerMobileClose=$('player-mobile-close');
      dom.playerMobileQueue=$('player-mobile-queue');

      dom.playlistMain=document.querySelector('.playlist-main');
      dom.playlistList=$('playlist-list');
      dom.playlistInfo=$('playlist-info');
      dom.playlistPanel=document.querySelector('.playlist-panel');
      dom.clearQueueBtn=$('clear-playlist-btn');
      dom.mobilePlaylistBack=$('mobile-playlist-back');
      dom.mobilePlaylistDelete=$('mobile-playlist-delete');
      dom.playlistSelectRow=$('playlist-select-row');
      dom.playlistSelectTools=$('playlist-select-tools');
      dom.playlistSelect=$('playlist-select');
      dom.deletePlaylistBtn=$('delete-playlist-btn');
      dom.editPlaylistBtn=$('edit-playlist-btn');
      dom.sharePlaylistBtn=$('share-playlist-btn');
      dom.insightsShareCard=$('insights-share-card');
      dom.newPlaylistBtn=$('new-playlist-btn');
      dom.importPlaylistBtn=$('import-playlist-btn');
      dom.importPlaylistInput=$('import-playlist-input');
      dom.importPlaylistModal=$('import-playlist-modal');
      dom.importPlaylistUrl=$('import-playlist-url');
      dom.importPlaylistNote=$('import-playlist-note');
      dom.importPlaylistFileBtn=$('import-playlist-file-btn');
      dom.importPlaylistConfirm=$('import-playlist-confirm');
      dom.importPlaylistCancel=$('import-playlist-cancel');
      dom.importPlaylistClose=$('import-playlist-close');
      dom.exportPlaylistBtn=$('export-playlist-btn');

      dom.playlistModal=$('playlist-modal');
      dom.playlistNameInput=$('playlist-name-input');
      dom.playlistDescInput=$('playlist-desc-input');
      dom.playlistConfirmBtn=$('playlist-confirm-btn');
      dom.playlistCancelBtn=$('playlist-cancel-btn');
      dom.playlistCloseBtn=$('playlist-close');

      dom.savePlaylistModal=$('save-playlist-modal');
      dom.savePlaylistOptions=$('save-playlist-options');
      dom.savePlaylistTitle=$('save-playlist-title');
      dom.savePlaylistDescription=$('save-playlist-description');
      dom.savePlaylistCloseBtn=$('save-playlist-close');
      dom.savePlaylistCreateBtn=$('save-playlist-create');

      dom.clientDownloadButton=$('client-download-nav-button');
      dom.clientDownloadModal=$('client-download-modal');
      dom.clientDownloadClose=$('client-download-close');
      dom.clientDownloadGeneric=$('client-download-generic');
      dom.clientDownloadMeta=$('client-download-meta');
      dom.clientDownloadNotes=$('client-download-notes');
      dom.clientDownloadExeSize=$('client-download-exe-size');
      dom.clientDownloadApkSize=$('client-download-apk-size');
      dom.clientDownloadExeGitee=$('client-download-exe-gitee');
      dom.clientDownloadApkGitee=$('client-download-apk-gitee');
      dom.iosInstallGuide=$('ios-install-guide');
      dom.iosNotSafariTip=$('ios-not-safari-tip');
      dom.iosAlreadyInstalled=$('ios-already-installed');
      dom.aboutLink=$('about-link');
      dom.aboutModal=$('about-modal');
      dom.aboutClose=$('about-close');
      dom.privacyLink=$('privacy-link');
      dom.privacyModal=$('privacy-modal');
      dom.privacyClose=$('privacy-close');
      dom.disclaimerLink=$('disclaimer-link');
      dom.disclaimerModal=$('disclaimer-modal');
      dom.disclaimerClose=$('disclaimer-close');
      dom.announcementModal=$('announcement-modal');
      dom.announcementContent=$('announcement-content');
      dom.announcementClose=$('announcement-close');
      dom.announcementConfirm=$('announcement-confirm');
      dom.workspaceModal=$('workspace-modal');
      dom.workspaceContent=$('workspace-content');
      dom.workspaceTitle=$('workspace-title');
      dom.workspaceCloseBtn=$('workspace-close');

      dom.themeToggle=$('theme-toggle');
      dom.themeIcon=$('theme-icon');
      dom.accountNavButton=$('account-nav-button');
      dom.accountNavAvatar=$('account-nav-avatar');
      dom.accountNavLabel=$('account-nav-label');
      dom.loginModal=$('login-modal');
      dom.loginForm=$('login-form');
      dom.loginTitle=$('login-title');
      dom.loginDescription=$('login-description');
      dom.loginAccountInput=$('login-account-input');
      dom.loginPasswordInput=$('login-password-input');
      dom.loginSubmit=$('login-submit');
      dom.loginError=$('login-error');
      dom.authTabLogin=$('auth-tab-login');
      dom.authTabRegister=$('auth-tab-register');
      dom.googleAuthBtn=$('google-auth-btn');
      dom.googleAuthLabel=$('google-auth-label');
      dom.registerForm=$('register-form');
      dom.registerEmailInput=$('register-email-input');
      dom.registerCodeInput=$('register-code-input');
      dom.registerUsernameInput=$('register-username-input');
      dom.registerPasswordInput=$('register-password-input');
      dom.registerSendCode=$('register-send-code');
      dom.registerSubmit=$('register-submit');
      dom.registerError=$('register-error');
      dom.accountProfileView=$('account-profile-view');
      dom.accountProfileName=$('account-profile-name');
      dom.accountProfileId=$('account-profile-id');
      dom.accountAvatarPreview=$('account-avatar-preview');
      dom.accountDisplayName=$('account-display-name');
      dom.accountAvatarUrl=$('account-avatar-url');
      dom.accountProfileForm=$('account-profile-form');
      dom.accountPasswordForm=$('account-password-form');
      dom.accountCurrentPassword=$('account-current-password');
      dom.accountNewPassword=$('account-new-password');
      dom.listeningSummary=$('listening-summary-content');
      dom.accountLogout=$('account-logout');
      dom.accountDeletePassword=$('account-delete-password');
      dom.accountDelete=$('account-delete');
      dom.loginCloseBtn=$('login-close');
      dom.androidUpdateModal=$('android-update-modal');
      dom.androidUpdateClose=$('android-update-close');
      dom.androidUpdateLater=$('android-update-later');
      dom.androidUpdateInstall=$('android-update-install');
      dom.androidUpdateVersion=$('android-update-version');
      dom.androidUpdateCurrent=$('android-update-current');
      dom.androidUpdateNotes=$('android-update-notes');
      dom.mobileNav=$('mobile-nav');
      dom.toplistPage=$('toplist-page');
      dom.layout=document.querySelector('.layout');
    }

    const mobileViews=['search','toplist','lyrics','queue','me'];
    let mobileViewBeforeLyrics='search';

    function openWorkspace(view){
      const isSearch=view==='search';
      const isFavorites=view==='favorites';
      const isPlaylists=view==='playlists';
      const isQueue=view==='queue';
      if(!isSearch&&!isFavorites&&!isPlaylists&&!isQueue)return;
      const searchPanel=document.querySelector('.layout > .search-panel');
      const playlistPanel=document.querySelector('.layout > .playlist-panel');
      if(!searchPanel||!playlistPanel)return;
      dom.workspaceContent.className=`workspace-content ${isSearch?'workspace-search':'workspace-library'}${!isSearch&&!isQueue?' workspace-library-only':''}`;
      if(isPlaylists)workspaceDesktopPlaylistId=null;
      dom.workspaceModal.classList.toggle('workspace-search-open',isSearch);
      dom.workspaceModal.classList.toggle('workspace-library-open',!isSearch);
      dom.workspaceContent.replaceChildren();
      if(isSearch){
        dom.workspaceContent.append(searchPanel);
        dom.workspaceTitle.textContent='搜索';
      }else{
        dom.workspaceContent.append(playlistPanel);
        if(!workspaceRemovedPlaylistControls.length){
          workspaceRemovedPlaylistControls=[dom.playlistSelectTools,dom.playlistSelectRow]
            .filter(element=>element?.parentNode)
            .map(element=>({element,parent:element.parentNode,next:element.nextSibling}));
          workspaceRemovedPlaylistControls.forEach(({element})=>element.remove());
        }
        const tabs=playlistPanel.querySelector('.playlist-tabs');
        if(workspaceRemovedTabs.length){
          workspaceRemovedTabs.forEach(tab=>tabs?.appendChild(tab));
          workspaceRemovedTabs=[];
        }
        const removeTabs=isQueue
          ? ['favorites','playlists']
          : isFavorites
            ? ['results','playlists']
            : ['results'];
        if(tabs){
          workspaceRemovedTabs=removeTabs
            .map(name=>tabs.querySelector(`.playlist-tab[data-tab="${name}"]`))
            .filter(Boolean);
          workspaceRemovedTabs.forEach(tab=>tab.remove());
        }
        const tab=isQueue?'results':(isFavorites?'favorites':'playlists');
        document.querySelector(`.playlist-tab[data-tab="${tab}"]`)?.click();
        dom.workspaceTitle.textContent=isQueue?'播放列表':(isFavorites?'我的收藏':'我的歌单');
      }
      dom.workspaceModal.classList.add('show');
      dom.workspaceModal.setAttribute('aria-hidden','false');
      if(isSearch)setTimeout(()=>dom.searchInput?.focus(),40);
    }

    function closeWorkspace(){
      const searchPanel=dom.workspaceContent.querySelector('.search-panel');
      const playlistPanel=dom.workspaceContent.querySelector('.playlist-panel');
      if(searchPanel)dom.layout.appendChild(searchPanel);
      if(playlistPanel){
        dom.layout.appendChild(playlistPanel);
        workspaceRemovedPlaylistControls.forEach(({element,parent,next})=>{
          if(!parent||!element)return;
          parent.insertBefore(element,next&&next.parentNode===parent?next:null);
        });
        workspaceRemovedPlaylistControls=[];
        if(workspaceRemovedTabs.length){
          const tabs=playlistPanel.querySelector('.playlist-tabs');
          const ordered=['results','favorites','playlists'];
          workspaceRemovedTabs.sort((a,b)=>ordered.indexOf(a.dataset.tab)-ordered.indexOf(b.dataset.tab));
          workspaceRemovedTabs.forEach(tab=>{
            if(!tabs)return;
            const before=[...tabs.children].find(item=>ordered.indexOf(item.dataset.tab)>ordered.indexOf(tab.dataset.tab));
            tabs.insertBefore(tab,before||null);
          });
          workspaceRemovedTabs=[];
        }
      }
      dom.workspaceContent.replaceChildren();
      dom.workspaceModal.classList.remove('show');
      dom.workspaceModal.classList.remove('workspace-search-open');
      dom.workspaceModal.classList.remove('workspace-library-open');
      dom.workspaceModal.setAttribute('aria-hidden','true');
    }

    // GitHub Release 信息：版本、发布时间、安装包大小与更新日志。
    let clientReleaseCache={at:0,data:null};
    function formatFileSize(bytes){
      const value=Number(bytes)||0;
      if(value<=0)return '';
      return value>=1024*1024?`${(value/1048576).toFixed(1)} MB`:`${Math.round(value/1024)} KB`;
    }
    function applyClientReleaseInfo(release){
      if(!dom.clientDownloadMeta)return;
      const name=String(release?.tag_name||release?.name||'').replace(/^v/,'');
      const published=release?.published_at?new Date(release.published_at).toLocaleDateString('zh-CN'):'';
      dom.clientDownloadMeta.textContent=name?`最新版本 v${name}${published?` · ${published} 发布`:''}`:'版本信息暂时不可用，下载链接依然有效。';
      const assets=Array.isArray(release?.assets)?release.assets:[];
      const sizeOf=(suffix)=>{
        const asset=assets.find(item=>String(item.name||'').toLowerCase().endsWith(suffix));
        return asset?formatFileSize(asset.size):'';
      };
      const exe=sizeOf('setup-x64.exe');
      const apk=sizeOf('halo-music.apk');
      if(dom.clientDownloadExeSize&&exe)dom.clientDownloadExeSize.textContent=`.exe · NSIS · ${exe}`;
      if(dom.clientDownloadApkSize&&apk)dom.clientDownloadApkSize.textContent=`.apk · ${apk}`;
      if(!dom.clientDownloadNotes)return;
      dom.clientDownloadNotes.replaceChildren();
      const lines=String(release?.body||'')
        .split(/\r?\n/)
        .map(line=>line.replace(/^[-*]\s*/,'').trim())
        .filter(line=>line&&!line.startsWith('#'))
        .slice(0,6);
      (lines.length?lines:['本次更新内容请查看 GitHub Release']).forEach(line=>{
        const li=document.createElement('li');
        li.textContent=line.slice(0,120);
        dom.clientDownloadNotes.appendChild(li);
      });
    }
    async function loadClientReleaseInfo(){
      if(clientReleaseCache.data&&Date.now()-clientReleaseCache.at<10*60*1000){
        applyClientReleaseInfo(clientReleaseCache.data);
        return;
      }
      try{
        const response=await fetch('https://api.github.com/repos/zhoujungis/halo_music/releases/latest',{headers:{Accept:'application/vnd.github+json'}});
        if(!response.ok)throw new Error(`release info ${response.status}`);
        const data=await response.json();
        clientReleaseCache={at:Date.now(),data};
        applyClientReleaseInfo(data);
      }catch(error){
        console.warn('client release info unavailable',error);
        if(dom.clientDownloadMeta)dom.clientDownloadMeta.textContent='版本信息暂时获取失败，下载链接仍然可以正常使用。';
      }
    }

    // Gitee 国内直连镜像：服务端配置齐全时才把入口放出来。
    let giteeLinksLoaded=false;
    async function loadGiteeDownloadLinks(){
      if(giteeLinksLoaded)return;
      try{
        const response=await fetch('/api/version',{cache:'no-store',credentials:'same-origin'});
        if(!response.ok)return;
        const gitee=(await response.json())?.gitee;
        if(!gitee)return;
        if(dom.clientDownloadExeGitee){dom.clientDownloadExeGitee.href=gitee.windows;dom.clientDownloadExeGitee.hidden=false;}
        if(dom.clientDownloadApkGitee){dom.clientDownloadApkGitee.href=gitee.android;dom.clientDownloadApkGitee.hidden=false;}
        giteeLinksLoaded=true;
      }catch(error){
        console.warn('gitee download links unavailable',error);
      }
    }

    function openClientDownloadModal(){
      const ios=isIOSDevice();
      if(dom.clientDownloadGeneric)dom.clientDownloadGeneric.hidden=ios;
      if(dom.iosInstallGuide)dom.iosInstallGuide.hidden=!ios;
      if(ios){
        if(dom.iosNotSafariTip)dom.iosNotSafariTip.hidden=isIOSSafari();
        if(dom.iosAlreadyInstalled)dom.iosAlreadyInstalled.hidden=!isStandaloneApp();
      }
      dom.clientDownloadModal.classList.add('show');
      dom.clientDownloadModal.setAttribute('aria-hidden','false');
      loadClientReleaseInfo();
      loadGiteeDownloadLinks();
    }

    function closeClientDownloadModal(){
      dom.clientDownloadModal.classList.remove('show');
      dom.clientDownloadModal.setAttribute('aria-hidden','true');
    }

    function openInfoModal(modal){
      if(!modal)return;
      modal.classList.add('show');
      modal.setAttribute('aria-hidden','false');
    }

    function closeInfoModal(modal){
      if(!modal)return;
      modal.classList.remove('show');
      modal.setAttribute('aria-hidden','true');
    }

    function setDesktopView(view){
      const next=['search','toplist','lyrics','queue','me'].includes(view)?view:'lyrics';
      document.body.dataset.desktopView=next;
      const title=document.querySelector('.playlist-panel [data-i18n="playlistTitle"]');
      if(title)title.textContent=next==='me'?'我的':'队列';
      document.querySelectorAll('.desktop-nav [data-desktop-view]').forEach(button=>{
        if(button.dataset.desktopView===next)button.setAttribute('aria-current','page');
        else button.removeAttribute('aria-current');
      });
      if(next==='queue')document.querySelector('.playlist-tab[data-tab="results"]')?.click();
      if(next==='me')document.querySelector('.playlist-tab[data-tab="favorites"]')?.click();
      if(next==='lyrics'){
        requestAnimationFrame(()=>{
          const act=dom.lyricsInner?.querySelector('.lyrics-line.active');
          if(act)scrollLyricLineIntoView(dom.lyricsContainer,act,{isMobile:false,behavior:'auto'});
        });
      }
      if(next==='toplist')renderToplistPage();
      if(next==='search')setTimeout(()=>dom.searchInput?.focus(),80);
    }

    function setMobileView(view, options={}){
      const next=mobileViews.includes(view)?view:'search';
      const previousView=document.body.dataset.mobileView||'search';
      if(next==='lyrics'&&previousView&&previousView!=='lyrics')mobileViewBeforeLyrics=previousView;
      document.body.dataset.mobileView=next;
      if(next==='queue'||next==='me'){
        const title=document.querySelector('.playlist-panel [data-i18n="playlistTitle"]');
        if(title)title.textContent=next==='me'?'我的':'队列';
      }
      updateMobileLyricWindow(state.currentLyricIndex);
      document.querySelectorAll('[data-mobile-view]').forEach(btn=>{
        const active=btn.dataset.mobileView===next;
        if(active)btn.setAttribute('aria-current','page');
        else btn.removeAttribute('aria-current');
      });
      const isMobile=window.matchMedia('(max-width: 760px)').matches;
      document.querySelectorAll('.layout > .panel').forEach(panel=>{
        const panelView=panel.classList.contains('search-panel')?'search'
          :panel.classList.contains('player-panel')?'lyrics'
          :panel.classList.contains('toplist-panel')?'toplist'
          :'library';
        const visible=panelView===next||(panelView==='library'&&(next==='queue'||next==='me'));
        panel.setAttribute('aria-hidden',String(!visible&&isMobile));
      });
      if(next==='lyrics'&&isMobile){
        requestAnimationFrame(()=>{
          const act=dom.lyricsInner?.querySelector('.lyrics-line.active');
          if(act)scrollLyricLineIntoView(dom.lyricsContainer,act,{isMobile:true,behavior:'auto'});
        });
      }
      if(next==='toplist')renderToplistPage();
      if(next==='me' && options.openFavorites){
        document.querySelector('.playlist-tab[data-tab="favorites"]')?.click();
      }
      if(next==='me' && isMobile && !options.openFavorites){
        const activeTab=document.querySelector('.playlist-tab.active')?.dataset.tab;
        if(activeTab==='results')document.querySelector('.playlist-tab[data-tab="favorites"]')?.click();
      }
      if((next==='lyrics'||next==='queue') && isMobile){
        document.querySelector('.playlist-tab[data-tab="results"]')?.click();
      }
    }

    function setupMobileNavigation(){
      setMobileView(document.body.dataset.mobileView||'search');
      dom.mobileNav.querySelectorAll('[data-mobile-view]').forEach(btn=>{
        btn.addEventListener('click',()=>setMobileView(btn.dataset.mobileView));
      });

      let touchStart=null;
      let suppressClickUntil=0;
      dom.layout.addEventListener('touchstart',event=>{
        if(event.touches.length!==1 || event.target.closest('input, select, audio'))return;
        const touch=event.touches[0];
        touchStart={x:touch.clientX,y:touch.clientY};
      },{passive:true});
      dom.layout.addEventListener('touchend',event=>{
        if(!touchStart || !event.changedTouches.length)return;
        const touch=event.changedTouches[0];
        const dx=touch.clientX-touchStart.x;
        const dy=touch.clientY-touchStart.y;
        touchStart=null;
        if(Math.abs(dx)<64 || Math.abs(dx)<Math.abs(dy)*1.25)return;
        const currentIndex=mobileViews.indexOf(document.body.dataset.mobileView||'search');
        // 子页面（睡眠 / 离线）不参与左右滑动切页。
        if(currentIndex<0)return;
        const nextIndex=Math.max(0,Math.min(mobileViews.length-1,currentIndex+(dx<0?1:-1)));
        if(nextIndex!==currentIndex){
          suppressClickUntil=Date.now()+350;
          setMobileView(mobileViews[nextIndex]);
        }
      },{passive:true});
      dom.layout.addEventListener('click',event=>{
        if(Date.now()<suppressClickUntil){event.preventDefault();event.stopPropagation();}
      },true);
      window.matchMedia('(max-width: 760px)').addEventListener('change',event=>{
        document.querySelectorAll('.layout > .panel').forEach(panel=>panel.setAttribute('aria-hidden',event.matches?panel.getAttribute('aria-hidden'):'false'));
        setMobileView(document.body.dataset.mobileView||'search');
      });
    }

    function setPlaymodeUI(){
      document.querySelectorAll('.playmode-btn').forEach(btn=>{
        btn.classList.toggle('active',btn.dataset.mode===state.playMode);
      });
      updatePlayerBar();
    }

    function setupEvents(){
      setupMediaSessionHandlers();
      setupNativeRemoteCommands();

      document.querySelectorAll('.desktop-nav [data-desktop-view]').forEach(button=>{
        button.addEventListener('click',()=>setDesktopView(button.dataset.desktopView));
      });
      dom.searchBtn.addEventListener('click',()=>{
        state.searchKeyword=dom.searchInput.value.trim(); state.noMoreResults=false;
        exitSearchSelectMode();
        searchAllSources(true);
      });
      document.querySelectorAll('[data-search-term]').forEach(button=>{
        button.addEventListener('click',()=>{
          const term=button.dataset.searchTerm||'';
          if(!term)return;
          dom.searchInput.value=term;
          state.searchKeyword=term;
          state.noMoreResults=false;
          exitSearchSelectMode();
          searchAllSources(true);
        });
      });
      dom.searchSelectToggle?.addEventListener('click',()=>setSearchSelectMode(!state.searchSelectMode));
      dom.searchBatchSelectAll.addEventListener('change',()=>{
        const tracks=getInterleavedSearchList();
        if(!tracks.length){
          dom.searchBatchSelectAll.checked=false;
          showToast(t('searchBatchNoResults'));
          return;
        }
        if(dom.searchBatchSelectAll.checked)tracks.forEach(track=>state.selectedSearchUids.add(track.uid));
        else state.selectedSearchUids.clear();
        updateBatchToolbar();
        renderMiniSearchList();
        renderPlaylistList();
      });
      dom.searchBatchQueue.addEventListener('click',addSelectedToPlayQueue);
      dom.searchBatchFavorite.addEventListener('click',addSelectedToFavorites);
      dom.searchBatchPlaylist.addEventListener('click',openBatchSavePlaylistModal);
      dom.searchInput.addEventListener('keydown',e=>{
        if(e.key==='Enter'){
          state.searchKeyword=dom.searchInput.value.trim();
          state.noMoreResults=false;
          searchAllSources(true);
        }
      });

      // 搜索一次性返回：滚动不再追加结果，避免列表顺序被后续批次打乱。

      dom.playBtn.addEventListener('click',togglePlayPause);
      if(dom.coverWrapper){
        dom.coverWrapper.addEventListener('click',togglePlayPause);
        dom.coverWrapper.addEventListener('keydown',event=>{
          if(event.key==='Enter'||event.key===' '){
            event.preventDefault();
            togglePlayPause();
          }
        });
      }
      dom.prevBtn.addEventListener('click',()=>playNext('prev'));
      dom.nextBtn.addEventListener('click',()=>playNext('next'));
      const openNowPlayingView=()=>{
        if(window.matchMedia('(max-width: 760px)').matches)setMobileView('lyrics');
        else setDesktopView('lyrics');
      };
      dom.playerBarOpen?.addEventListener('click',openNowPlayingView);
      dom.playerBarLyrics?.addEventListener('click',openNowPlayingView);
      dom.playerEmptySearch?.addEventListener('click',()=>{
        if(window.matchMedia('(max-width: 760px)').matches)setMobileView('search');
        else setDesktopView('search');
      });
      dom.playerEmptyQueue?.addEventListener('click',()=>{
        if(window.matchMedia('(max-width: 760px)').matches)setMobileView('queue');
        else setDesktopView('queue');
      });
      dom.playerMobileClose?.addEventListener('click',()=>setMobileView(mobileViewBeforeLyrics||'search'));
      dom.playerMobileQueue?.addEventListener('click',()=>setMobileView('queue'));
      dom.playerBarQueue?.addEventListener('click',()=>{
        if(window.matchMedia('(max-width: 760px)').matches)setMobileView('queue');
        else setDesktopView('queue');
      });
      dom.playerBarToggle?.addEventListener('click',togglePlayPause);
      dom.playerBarPrev?.addEventListener('click',()=>playNext('prev'));
      dom.playerBarNext?.addEventListener('click',()=>playNext('next'));
      dom.playerBarFav?.addEventListener('click',toggleFavoriteCurrent);
      dom.playerBarShuffle?.addEventListener('click',()=>{
        state.playMode=state.playMode==='shuffle'?'list':'shuffle';
        setPlaymodeUI();
      });
      dom.playerBarRepeat?.addEventListener('click',()=>{
        state.playMode=state.playMode==='single'?'list':'single';
        setPlaymodeUI();
      });
      dom.playerBarVolume?.addEventListener('input',()=>{
        const value=parseFloat(dom.playerBarVolume.value);
        dom.audio.volume=value;
        if(dom.volumeSlider)dom.volumeSlider.value=String(value);
      });
      dom.playerBarMute?.addEventListener('click',()=>{
        dom.audio.muted=!dom.audio.muted;
        dom.playerBarMute.classList.toggle('is-active',dom.audio.muted);
      });
      if(dom.playerBarSeek){
        let barDragging=false;
        const seekBarToClientX=clientX=>{
          const duration=Number.isFinite(dom.audio.duration)&&dom.audio.duration>0
            ? dom.audio.duration
            : (Number(state.currentTrack?.duration)||0);
          if(!duration)return;
          const rect=dom.playerBarSeek.getBoundingClientRect();
          if(!rect.width)return;
          const ratio=Math.min(1,Math.max(0,(clientX-rect.left)/rect.width));
          const targetTime=duration*ratio;
          if(Number.isFinite(dom.audio.duration)&&dom.audio.duration>0){
            dom.audio.currentTime=targetTime;
          }
          updatePlayerBarProgress(targetTime,duration);
        };
        dom.playerBarSeek.addEventListener('pointerdown',event=>{
          barDragging=true;
          dom.playerBarSeek.classList.add('is-dragging');
          dom.playerBarSeek.setPointerCapture?.(event.pointerId);
          seekBarToClientX(event.clientX);
        });
        dom.playerBarSeek.addEventListener('pointermove',event=>{
          if(!barDragging)return;
          seekBarToClientX(event.clientX);
        });
        const endBarDrag=()=>{
          if(!barDragging)return;
          barDragging=false;
          dom.playerBarSeek.classList.remove('is-dragging');
        };
        dom.playerBarSeek.addEventListener('pointerup',endBarDrag);
        dom.playerBarSeek.addEventListener('pointercancel',endBarDrag);
        dom.playerBarSeek.addEventListener('click',event=>seekBarToClientX(event.clientX));
      }
      dom.favBtn.addEventListener('click',toggleFavoriteCurrent);
      dom.saveToPlaylistBtn.addEventListener('click',openSavePlaylistModal);
      dom.queueAddCurrentBtn?.addEventListener('click',()=>{
        if(!state.currentTrack){showToast(t('toastNoCurrentTrack'));return;}
        addToPlayQueue(state.currentTrack);
      });
      dom.downloadBtn?.addEventListener('click',downloadCurrentTrack);
      dom.sleepTimerOptions?.querySelectorAll('.sleep-timer-option').forEach(option=>{
        option.addEventListener('click',()=>{
          if(option.hasAttribute('data-custom')){
            if(dom.sleepCustomForm)dom.sleepCustomForm.hidden=false;
            dom.sleepCustomInput?.focus();
            dom.sleepCustomInput?.select?.();
            return;
          }
          if(option.dataset.mode==='track')startTrackSleepTimer();
          else startDurationSleepTimer(Number(option.dataset.minutes)||30);
        });
      });
      dom.sleepCustomForm?.addEventListener('submit',event=>{
        event.preventDefault();
        const value=Math.round(Number(dom.sleepCustomInput?.value));
        if(!Number.isFinite(value)||value<1){
          showToast(bilingual('请输入 1-600 之间的分钟数','Enter a duration between 1 and 600 minutes'));
          return;
        }
        startDurationSleepTimer(Math.min(600,value));
        if(dom.sleepCustomInput)dom.sleepCustomInput.value='';
      });
      dom.sleepTimerCancel?.addEventListener('click',cancelSleepTimer);
      dom.pipLyricsBtn?.addEventListener('click',toggleFloatingLyrics);
      if(dom.pipLyricsBtn)dom.pipLyricsBtn.hidden=!floatingLyricsAvailable();
      dom.offlineImportBtn?.addEventListener('click',()=>dom.offlineImportInput?.click());
      dom.offlineImportInput?.addEventListener('change',()=>{
        const files=Array.from(dom.offlineImportInput.files||[]);
        dom.offlineImportInput.value='';
        importLocalAudioFiles(files);
      });

      dom.volumeSlider.addEventListener('input',()=>{
        // 淡出过程中用户手动调音量：以用户操作为准，撤销定时器。
        if(sleepTimer.fading)cancelSleepTimer();
        dom.audio.volume=parseFloat(dom.volumeSlider.value);
        if(dom.playerBarVolume)dom.playerBarVolume.value=dom.volumeSlider.value;
      });

      dom.audio.addEventListener('timeupdate',()=>{
        if(!state.isPlaying&&!dom.audio.paused&&!dom.audio.ended)syncAudioPlayingUI();
        const cur=dom.audio.currentTime||0, dur=dom.audio.duration||0;
        dom.currentTime.textContent=formatTime(cur);
        dom.totalTime.textContent=formatTime(dur||0);
        if(dur>0){
          const r=cur/dur;
          dom.progressBar.style.transform='scaleX('+r+')';
          const w=dom.progressWrapper.clientWidth;
          dom.progressHandle.style.left=(w*r)+'px';
        }
        audioAnalyser.sync(dom.audio);
        audioLevel = audioAnalyser.getAudioLevel(cur, dom.audio.volume || 1);
        updateLyricsHighlight(cur);
        updatePipProgress(cur,dur);
        updatePlayerBarProgress(cur,dur);
        pushNativeLyrics();
        pushNativePlaybackState();
      });
      dom.audio.addEventListener('play',()=>{
        syncAudioPlayingUI();
      });
      dom.audio.addEventListener('pause',()=>{
        // 切歌重置音源时浏览器会补发 pause；此时保持媒体会话为播放中，
        // 否则 iOS/Android 会当成真的暂停，后台自动切歌就断在这里。
        if(playbackHandoff)return;
        // 曲末自然结束时浏览器也会先派发一次 ended=true 的 pause：若未命中睡眠定时且列表仍有下一首，交给 ended 自动接棒。
        if(dom.audio.ended&&sleepTimer.mode!=='track'&&!sleepTimer.fading&&getNextTrackTarget('next'))return;
        state.isPlaying=false;
        playerFSM.transition(PlayerEvent.PAUSE);
        audioAnalyser.sync(dom.audio);
        updateDesktopPlaybackVisual();
        updatePlayMarks();
        setPlayIcon(dom.playBtn,false);
        dom.playerStatus.textContent=t('playerStatusPaused');
        audioLevel = 0;
        updateMediaSession(state.currentTrack);
        pushNativeLyrics(true);
        pushNativePlaybackState(true);
      });
      dom.audio.addEventListener('waiting',()=>{
        if(!state.isPlaying)return;
        playerFSM.transition(PlayerEvent.BUFFER);
        dom.playerStatus.textContent=t('playerStatusBuffering');
      });
      dom.audio.addEventListener('playing',()=>{
        // 真正解码出音频帧才重置失败计数并上报历史，避免 429/失效链接在 play() 阶段触发无限切歌死循环。
        consecutivePlayFailures=0;
        if(state.currentTrack){
          state.currentTrack._refreshTries=0;
          if(state.currentTrack._recordedToken!==playbackRequestToken){
            state.currentTrack._recordedToken=playbackRequestToken;
            recordPlayedTrack(state.currentTrack);
          }
        }
        if(dom.audio.paused||dom.audio.ended)return;
        if(!state.isPlaying)syncAudioPlayingUI();
        else dom.playerStatus.textContent=t('playerStatusPlaying');
      });
      dom.audio.addEventListener('canplay',()=>{
        if(dom.audio.paused||dom.audio.ended)return;
        if(!state.isPlaying)syncAudioPlayingUI();
        else dom.playerStatus.textContent=t('playerStatusPlaying');
      });
      dom.audio.addEventListener('ended',()=>{
        audioLevel = 0;
        audioAnalyser.sync(dom.audio);
        // 立刻把「元素已结束」上报给原生服务：切歌万一卡住，它能据此补发 next。
        pushNativePlaybackState(true);
        // 睡眠定时命中时停在当前这首，不触发自动切歌。
        if(consumeSleepTimerAtTrackEnd()){
          state.isPlaying=false;
          updateDesktopPlaybackVisual();
          updatePlayMarks();
          setPlayIcon(dom.playBtn,false);
          dom.playerStatus.textContent=t('playerStatusPaused');
          updateMediaSession(state.currentTrack);
          pushNativePlaybackState(true);
          return;
        }
        advanceAfterTrackEnds();
      });
      dom.audio.addEventListener('durationchange',()=>{
        updatePlayerBarProgress(dom.audio.currentTime||0,dom.audio.duration||0);
      });
      dom.audio.addEventListener('seeked',()=>{
        updatePlayerBarProgress(dom.audio.currentTime||0,dom.audio.duration||0);
      });
      // 网易免费音源对版权歌曲只给 30 秒试听：元数据一到就查时长。
      dom.audio.addEventListener('loadedmetadata',()=>{
        updatePlayerBarProgress(dom.audio.currentTime||0,dom.audio.duration||0);
        const track=state.currentTrack;
        if(!track||track._previewChecked)return;
        track._previewChecked=true;
        const dur=dom.audio.duration;
        if(!isFinite(dur)||dur<=0||dur>PREVIEW_MAX_SECONDS)return;
        handlePreviewClip(track);
      });
      dom.audio.addEventListener('error',()=>{
        const track=state.currentTrack;
        if(!track)return;
        // 记录出错时的请求代数：若错误处理期间用户/自动跳已切歌，放弃过期恢复。
        const requestToken=playbackRequestToken;
        // -1) 离线副本损坏或被系统清理：丢掉缓存，后面按在线音源恢复。
        const offlineUid=offlineUidFor(track);
        const offline=offlineUid?offlineUrlCache.get(offlineUid):'';
        if(offline&&dom.audio.getAttribute('src')===offline){
          dropOfflineTrack(offlineUid);
          showToast(bilingual('本地文件无法播放，已切回在线音源','Local file failed, switched back to streaming'));
        }
        // 0) 本地文件播不了就丢掉本地路径，回退在线音源。
        if(track.localAudio){
          const local=track.localAudio;
          track.localAudio='';
          track.audioUrl='';
          track.audioCandidates=[];
          track.detailsLoaded=false;
          track._refreshTries=0;
          try{URL.revokeObjectURL(local);}catch(error){}
          showToast(t('toastLocalFallback'));
          ensureTrackDetails(track,{forceRefresh:true}).then(()=>{
            if(requestToken!==playbackRequestToken)return;
            if(track.audioUrl)playTrack(track,state.playContext,{detailsReady:true,continuePlayback:true});
            else showToast(t('toastPlayError'));
          }).catch(()=>{
            if(requestToken!==playbackRequestToken)return;
            showToast(t('toastPlayError'));
            dom.playerStatus.textContent=t('playerStatusIdle');
          });
          return;
        }
        // 1) 先切换同曲的其它已校验候选线路（服务器返回的多条音源）。
        const candidates=track.audioCandidates||[];
        const next=candidates[audioCandidateIndex+1];
        if(next&&next!==track.audioUrl){
          audioCandidateIndex+=1;
          track.audioUrl=next;
          releaseActivePlaybackBlob();
          dom.audio.autoplay=true;
          dom.audio.src=next;
          dom.audio.play().catch(()=>{});
          return;
        }
        // 2) 服务器缓存线路可能已失效：绕过缓存强制重新解析并更新缓存。
        const refreshTries=track._refreshTries||0;
        if(refreshTries>=2){
          handleTerminalPlayFailure();
          return;
        }
        track._refreshTries=refreshTries+1;
        ensureTrackDetails(track,{forceRefresh:true}).then(()=>{
          if(requestToken!==playbackRequestToken)return;
          if(track.audioUrl){
            playTrack(track,state.playContext,{detailsReady:true,continuePlayback:true});
          }else{
            handleTerminalPlayFailure();
          }
        }).catch(()=>{
          if(requestToken!==playbackRequestToken)return;
          handleTerminalPlayFailure();
        });
      });

      // iOS/Android 后台可能拒绝起播或把媒体加载挂起；回到前台后重新拉起一次。
      document.addEventListener('visibilitychange',()=>{
        if(document.hidden||!pendingResumeOnVisible)return;
        pendingResumeOnVisible=false;
        if(!dom.audio.src)return;
        const dur=dom.audio.duration;
        const finished=dom.audio.ended||(Number.isFinite(dur)&&dur>0&&dom.audio.currentTime>=dur-1);
        // 后台期间这首已经播完但没切歌：回前台直接补切下一首。
        if(finished){advanceAfterTrackEnds();return;}
        if(!dom.audio.paused)return;
        // 被挂起的资源加载不会自己恢复，回前台必须重新触发一次加载。
        if(dom.audio.readyState===0)dom.audio.load();
        dom.audio.play().catch(()=>{});
      });

      // 进度条：按住拖拽即可连续快进/快退。
      const seekToClientX=clientX=>{
        const rect=dom.progressWrapper.getBoundingClientRect();
        const ratio=Math.max(0,Math.min(1,(clientX-rect.left)/rect.width));
        const dur=dom.audio.duration||0;
        if(dur>0)dom.audio.currentTime=dur*ratio;
      };
      dom.progressWrapper.addEventListener('pointerdown',event=>{
        if(!dom.audio.src)return;
        event.preventDefault();
        seekToClientX(event.clientX);
        const onMove=moveEvent=>seekToClientX(moveEvent.clientX);
        const onUp=()=>{
          window.removeEventListener('pointermove',onMove);
          window.removeEventListener('pointerup',onUp);
          window.removeEventListener('pointercancel',onUp);
        };
        window.addEventListener('pointermove',onMove);
        window.addEventListener('pointerup',onUp);
        window.addEventListener('pointercancel',onUp);
      });

      document.querySelectorAll('.playlist-tab').forEach(tab=>{
        tab.addEventListener('click',()=>{
          document.querySelectorAll('.playlist-tab').forEach(el=>el.classList.toggle('active',el===tab));
          const tName=tab.dataset.tab;
          const sleepView=$('playlist-sleep-view');
          const offlineView=$('playlist-offline-view');
          if(sleepView)sleepView.hidden=tName!=='sleep';
          if(offlineView)offlineView.hidden=tName!=='offline';
          if(tName==='sleep'||tName==='offline'){
            closeAccountProfile();
            state.mobilePlaylistDetailId=null;
            renderPlaylistList();
            return;
          }
          if(tName==='profile'){
            if(!state.isAuthenticated){closeAccountProfile();renderPlaylistList();return;}
            loadAccountProfile();
            return;
          }
          closeAccountProfile();
          state.mobilePlaylistDetailId=null;
          if(tName==='results'){
            state.playContext.type='queue';state.playContext.playlistId=null;
          }else if(tName==='favorites'){
            state.playContext.type='favorites';state.playContext.playlistId=null;
          }else{
            state.playContext.type='playlist';
            if(state.playlists.length&&!state.playContext.playlistId)state.playContext.playlistId=state.playlists[0].id;
          }
          updatePlaymodeVisibility();
          renderPlaylistList();
        });
      });

      dom.deletePlaylistBtn.addEventListener('click',deleteSelectedPlaylist);
      dom.editPlaylistBtn?.addEventListener('click',()=>{
        const pl=state.playlists.find(item=>item.id===getSelectedPlaylistId());
        if(!pl){showToast(t('toastNeedPlaylistSelected'));return;}
        openPlaylistModal(pl);
      });
      dom.sharePlaylistBtn?.addEventListener('click',shareCurrentPlaylist);
      dom.insightsShareCard?.addEventListener('click',buildInsightsShareCard);
      dom.newPlaylistBtn.addEventListener('click',()=>openPlaylistModal());
      dom.importPlaylistBtn.addEventListener('click',openImportPlaylistModal);
      dom.importPlaylistFileBtn.addEventListener('click',()=>dom.importPlaylistInput.click());
      dom.importPlaylistConfirm.addEventListener('click',importPlaylistFromLink);
      dom.importPlaylistCancel.addEventListener('click',closeImportPlaylistModal);
      dom.importPlaylistClose.addEventListener('click',closeImportPlaylistModal);
      dom.importPlaylistModal.addEventListener('click',e=>{if(e.target===dom.importPlaylistModal)closeImportPlaylistModal();});
      dom.importPlaylistUrl.addEventListener('keydown',e=>{
        if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();importPlaylistFromLink();}
      });
      dom.importPlaylistUrl.addEventListener('paste',()=>{
        if(window.matchMedia('(max-width:760px) and (hover:none)').matches){
          setTimeout(()=>dom.importPlaylistUrl.blur(),0);
        }
      });
      dom.importPlaylistInput.addEventListener('change',handleImportPlaylistFile);
      dom.exportPlaylistBtn.addEventListener('click',exportPlaylistData);
      dom.playlistConfirmBtn.addEventListener('click',createPlaylist);
      dom.playlistCancelBtn.addEventListener('click',closePlaylistModal);
      dom.playlistCloseBtn.addEventListener('click',closePlaylistModal);
      dom.playlistModal.addEventListener('click',e=>{if(e.target===dom.playlistModal)closePlaylistModal();});
      dom.savePlaylistCloseBtn.addEventListener('click',closeSavePlaylistModal);
      dom.savePlaylistCreateBtn.addEventListener('click',createPlaylistForTrack);
      dom.savePlaylistModal.addEventListener('click',e=>{if(e.target===dom.savePlaylistModal)closeSavePlaylistModal();});
      dom.mobilePlaylistBack.addEventListener('click',closeMobilePlaylistDetail);
      dom.mobilePlaylistDelete.addEventListener('click',deleteSelectedPlaylist);
      dom.clientDownloadButton.addEventListener('click',openClientDownloadModal);
      dom.clientDownloadClose.addEventListener('click',closeClientDownloadModal);
      dom.clientDownloadModal.addEventListener('click',e=>{if(e.target===dom.clientDownloadModal)closeClientDownloadModal();});
      dom.announcementClose?.addEventListener('click',dismissAnnouncementModal);
      dom.announcementConfirm?.addEventListener('click',dismissAnnouncementModal);
      dom.announcementModal?.addEventListener('click',e=>{if(e.target===dom.announcementModal)dismissAnnouncementModal();});

      [
        [dom.aboutLink,dom.aboutModal,dom.aboutClose],
        [dom.privacyLink,dom.privacyModal,dom.privacyClose],
        [dom.disclaimerLink,dom.disclaimerModal,dom.disclaimerClose]
      ].forEach(([link,modal,close])=>{
        link?.addEventListener('click',()=>openInfoModal(modal));
        close?.addEventListener('click',()=>closeInfoModal(modal));
        modal?.addEventListener('click',e=>{if(e.target===modal)closeInfoModal(modal);});
      });
      dom.workspaceCloseBtn.addEventListener('click',closeWorkspace);
      dom.workspaceModal.addEventListener('click',e=>{if(e.target===dom.workspaceModal)closeWorkspace();});

      dom.androidUpdateClose.addEventListener('click',()=>dismissAndroidUpdate(pendingAndroidUpdateVersion));
      dom.androidUpdateLater.addEventListener('click',()=>dismissAndroidUpdate(pendingAndroidUpdateVersion));
      dom.androidUpdateInstall.addEventListener('click',()=>{
        if(!pendingAndroidUpdateUrl)return;
        window.location.assign(pendingAndroidUpdateUrl);
      });
      dom.androidUpdateModal.addEventListener('click',e=>{if(e.target===dom.androidUpdateModal)dismissAndroidUpdate(pendingAndroidUpdateVersion);});

      dom.themeToggle.addEventListener('click',toggleTheme);
      dom.accountNavButton?.addEventListener('click',()=>{
        if(!state.isAuthenticated){openLoginModal('login');return;}
        if(window.matchMedia('(max-width: 760px)').matches)setMobileView('me');
        else setDesktopView('me');
      });
      dom.loginCloseBtn.addEventListener('click',closeLoginModal);
      dom.loginModal.addEventListener('click',e=>{if(e.target===dom.loginModal)closeLoginModal();});
      document.addEventListener('keydown',e=>{
        if(e.key==='Escape'&&dom.loginModal.classList.contains('show')){
          e.preventDefault();
          closeLoginModal();
        }
      });
      // 播放器快捷键：Space 播放/暂停，P/N 上下首，F 收藏，←/→ 快退快进。
      // 输入场景（输入框/弹窗/按钮焦点）不劫持，避免打断打字与原生激活。
      document.addEventListener('keydown',e=>{
        if(e.ctrlKey||e.metaKey||e.altKey)return;
        const target=e.target;
        if(target instanceof Element&&target.closest('input, textarea, select, [contenteditable]'))return;
        if(e.key!=='Escape'&&document.querySelector('.modal-backdrop.show'))return;
        if(target instanceof Element&&target.closest('button, a, [role="button"]')&&e.key===' ')return;
        if(e.key===' '){
          e.preventDefault();
          togglePlayPause();
        }
        else if(e.code==='KeyP'&&!e.repeat)playNext('prev');
        else if(e.code==='KeyN'&&!e.repeat)playNext('next');
        else if(e.code==='KeyF'&&!e.repeat){if(state.currentTrack)toggleFavoriteCurrent();}
        else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
          if(!dom.audio.src||!isFinite(dom.audio.duration)||dom.audio.duration<=0)return;
          e.preventDefault();
          const delta=e.key==='ArrowLeft'?-5:5;
          dom.audio.currentTime=Math.max(0,Math.min(dom.audio.duration,dom.audio.currentTime+delta));
        }
        else if(e.key==='ArrowUp'||e.key==='ArrowDown'){
          e.preventDefault();
          const step=e.key==='ArrowUp'?0.05:-0.05;
          const next=Math.max(0,Math.min(1,(dom.audio.volume||0)+step));
          dom.audio.volume=next;
          dom.audio.muted=false;
          dom.volumeSlider.value=String(next);
        }
        else if(e.code==='KeyM'&&!e.repeat){
          dom.audio.muted=!dom.audio.muted;
          showToast(dom.audio.muted?'已静音':'已取消静音');
        }
      });
      dom.loginForm.addEventListener('submit',e=>{e.preventDefault();submitLogin();});
      dom.registerForm.addEventListener('submit',e=>{e.preventDefault();submitRegister();});
      dom.registerSendCode.addEventListener('click',sendRegisterCode);
      dom.authTabLogin.addEventListener('click',()=>setAuthMode('login'));
      dom.authTabRegister.addEventListener('click',()=>setAuthMode('register'));
      dom.googleAuthBtn.addEventListener('click',startGoogleAuth);
      document.querySelectorAll('.auth-password-toggle').forEach(button=>{
        button.addEventListener('click',()=>{
          const input=$(button.dataset.target);
          if(!input)return;
          const show=input.type==='password';
          input.type=show?'text':'password';
          button.textContent=show?'隐藏':'显示';
          button.setAttribute('aria-label',show?'隐藏密码':'显示密码');
          input.focus();
        });
      });
      dom.accountProfileForm.addEventListener('submit',saveAccountProfile);
      dom.accountPasswordForm.addEventListener('submit',changeAccountPassword);
      dom.accountLogout.addEventListener('click',toggleAuth);
      dom.accountDelete.addEventListener('click',async()=>{
        if(!dom.accountDeletePassword.value){showToast('请输入当前密码以确认注销');return;}
        dom.accountDelete.disabled=true;
        try{
          await accountRequest('/api/account',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:dom.accountDeletePassword.value})});
          dom.audio.pause();state.isAuthenticated=false;state.profileName='';state.favorites=[];state.playlists=[];state.playQueue=[];state.currentTrack=null;document.body.classList.remove('has-track');
          closeAccountProfile();setAuthGate(false);renderPlaylistList();showToast('账户及关联数据已注销');
        }catch(error){showToast(error.message);}
        finally{dom.accountDelete.disabled=false;}
      });

      document.querySelectorAll('.playmode-btn').forEach(btn=>{
        btn.addEventListener('click',()=>{
          state.playMode=btn.dataset.mode;
          setPlaymodeUI();
          if(state.playMode==='list')showToast(t('toastPlaymodeList'));
          else if(state.playMode==='single')showToast(t('toastPlaymodeSingle'));
          else showToast(t('toastPlaymodeShuffle'));
        });
      });
      dom.clearQueueBtn?.addEventListener('click',clearPlayQueue);

    }

    // ===================== 初始化 =====================

    // ===================== 歌单分享 & 听歌分享卡 =====================

    let lastAccountSummary = null;

    async function copyTextToClipboard(text) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (error) {
        // fall through to the legacy path
      }
      try {
        const input = document.createElement('textarea');
        input.value = text;
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.select();
        const ok = document.execCommand('copy');
        input.remove();
        return ok;
      } catch (error) {
        return false;
      }
    }

    async function shareCurrentPlaylist() {
      if (!requireLibraryAccess()) return;
      const plId = getSelectedPlaylistId();
      const pl = state.playlists.find((item) => item.id === plId);
      if (!pl || !pl.tracks.length) {
        showToast('歌单里还没有歌曲，先加几首再分享吧');
        return;
      }
      const tracks = pl.tracks.map(serializeTrack).filter(Boolean);
      try {
        const response = await fetch('/api/share', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: pl.name, description: pl.desc || '', tracks }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          showToast(data.error || '分享失败，请稍后再试');
          return;
        }
        const url = data.url || `https://music.zhoujun.dev/s/${data.token}`;
        const copied = await copyTextToClipboard(url);
        showToast(copied ? `分享链接已复制：${url}` : `分享链接：${url}`, 5000);
      } catch (error) {
        console.warn('share playlist failed', error);
        showToast('分享失败，请稍后再试');
      }
    }

    async function importSharedPlaylist(token) {
      const clean = String(token || '').trim();
      if (!/^[a-z0-9]{6,32}$/i.test(clean)) return;
      try {
        const response = await fetch(`/api/share?id=${encodeURIComponent(clean)}`);
        if (!response.ok) throw new Error(`share ${response.status}`);
        const data = await response.json();
        const tracks = (Array.isArray(data.tracks) ? data.tracks : [])
          .map(deserializeTrack)
          .filter(Boolean);
        if (!tracks.length) {
          showToast('这个分享的歌单是空的');
          return;
        }
        const id = `pl-share-${clean}`;
        let playlist = state.playlists.find((item) => item.id === id);
        if (!playlist) {
          playlist = {
            id,
            name: data.name || '分享的歌单',
            desc: data.description || '',
            tracks,
          };
          state.playlists.push(playlist);
        }
        tracks.forEach((track) => {
          if (track.uid && !state.trackMap.has(track.uid)) state.trackMap.set(track.uid, track);
        });
        saveLibraryToStorage();
        renderPlaylistOptions();
        renderPlaylistList();
        showToast(`已导入歌单：${playlist.name}`, 3000);
      } catch (error) {
        console.warn('import shared playlist failed', error);
        showToast('分享链接无效或已失效');
      }
    }

    function importSharedFromUrl() {
      let share = '';
      try {
        share = new URL(window.location.href).searchParams.get('share') || '';
      } catch (error) {
        return;
      }
      if (!share) return;
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('share');
        history.replaceState(null, '', url.pathname + (url.searchParams.toString() ? `?${url.searchParams}` : '') + url.hash);
      } catch (error) {}
      importSharedPlaylist(share);
    }

    function drawRoundRect(ctx, x, y, width, height, radius) {
      const r = Math.min(radius, width / 2, height / 2);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + width, y, x + width, y + height, r);
      ctx.arcTo(x + width, y + height, x, y + height, r);
      ctx.arcTo(x, y + height, x, y, r);
      ctx.arcTo(x, y, x + width, y, r);
      ctx.closePath();
    }

    function fitCanvasText(ctx, text, maxWidth) {
      const value = String(text || '');
      if (ctx.measureText(value).width <= maxWidth) return value;
      let cut = value;
      while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) {
        cut = cut.slice(0, -1);
      }
      return `${cut}…`;
    }

    function drawInsightsWatermark(ctx, width, height, font, label) {
      const text = String(label || 'HALO MUSIC · music.zhoujun.dev').trim();
      if (!text) return;
      ctx.save();
      ctx.font = `600 22px ${font}`;
      ctx.fillStyle = 'rgba(24, 78, 48, 0.055)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const stepX = 360;
      const stepY = 230;
      for (let row = -1, y = 40; y < height + stepY; y += stepY, row += 1) {
        const offsetX = row % 2 === 0 ? 0 : stepX / 2;
        for (let x = -stepX + offsetX; x < width + stepX; x += stepX) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(-0.38);
          ctx.fillText(text, 0, 0);
          ctx.restore();
        }
      }
      ctx.restore();
    }

    function drawInsightsCard(canvas, summary, profileName) {
      const W = 1080;
      const H = 1440;
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const INK = '#16241c';
      const MUTED = '#5e7366';
      const GREEN = '#34b86d';
      const CREAM = '#f6fcf8';
      const ACCENT = '#2ea866';
      const HERO_INK = '#0f2e1c';
      const FONT = '"PingFang SC", "Source Han Sans SC", "Noto Sans SC", "Microsoft YaHei", sans-serif';
      const M = 64;
      const RIGHT = W - M;
      const EN_CARD = window.HaloI18n?.lang === 'en';
      const L = (zh, en) => (EN_CARD ? en : zh);

      // 纸张底色（浅绿清新纸感）
      const paper = ctx.createLinearGradient(0, 0, 0, H);
      paper.addColorStop(0, '#f8fcf9');
      paper.addColorStop(1, '#e6f6ec');
      ctx.fillStyle = paper;
      ctx.fillRect(0, 0, W, H);

      // 右上角柔光
      const glow = ctx.createRadialGradient(W - 40, 40, 20, W - 40, 40, 420);
      glow.addColorStop(0, 'rgba(143,227,168,0.34)');
      glow.addColorStop(1, 'rgba(143,227,168,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(W - 480, 0, 480, 480);

      // 品牌
      ctx.save();
      ctx.shadowColor = 'rgba(52,184,109,0.24)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = GREEN;
      drawRoundRect(ctx, M, 64, 64, 64, 18);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = CREAM;
      ctx.font = `700 34px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('H', M + 32, 64 + 43);
      ctx.textAlign = 'left';
      ctx.fillStyle = INK;
      ctx.font = `600 24px ${FONT}`;
      ctx.fillText('HALO MUSIC', M + 84, 96);
      ctx.fillStyle = MUTED;
      ctx.font = `400 20px ${FONT}`;
      ctx.fillText(L('听歌报告', 'LISTENING REPORT'), M + 84, 124);
      const qrSize = 116;
      const qrX = RIGHT - qrSize;
      const qrY = 46;
      ctx.save();
      ctx.shadowColor = 'rgba(22,36,28,0.09)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = '#ffffff';
      drawRoundRect(ctx, qrX, qrY, qrSize, qrSize, 16);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = 'rgba(22,36,28,0.08)';
      ctx.lineWidth = 1.5;
      drawRoundRect(ctx, qrX, qrY, qrSize, qrSize, 16);
      ctx.stroke();
      try {
        const qrMatrix = encodeQrMatrix('https://music.zhoujun.dev');
        const qrModules = qrMatrix.length;
        const qrPad = 8;
        const cell = Math.floor((qrSize - qrPad * 2) / qrModules);
        const gridSize = cell * qrModules;
        const originX = qrX + Math.round((qrSize - gridSize) / 2);
        const originY = qrY + Math.round((qrSize - gridSize) / 2);
        ctx.fillStyle = INK;
        for (let r = 0; r < qrModules; r += 1) {
          for (let c = 0; c < qrModules; c += 1) {
            if (qrMatrix[r][c]) {
              ctx.fillRect(originX + c * cell, originY + r * cell, cell, cell);
            }
          }
        }
      } catch (err) {
        console.warn('qr draw failed', err);
      }
      ctx.textAlign = 'center';
      ctx.fillStyle = MUTED;
      ctx.font = `500 14px ${FONT}`;
      ctx.fillText('music.zhoujun.dev', qrX + qrSize / 2, qrY + qrSize + 20);
      ctx.textAlign = 'left';

      // 标题
      ctx.fillStyle = INK;
      ctx.font = `700 68px ${FONT}`;
      ctx.fillText(L('我的听歌报告', 'My Listening Report'), M, 244);
      const now = new Date();
      const start = new Date(Date.now() - 29 * 86400000);
      const rangeText = `${String(start.getMonth() + 1).padStart(2, '0')}.${String(start.getDate()).padStart(2, '0')} – ${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`;
      ctx.fillStyle = MUTED;
      ctx.font = `400 26px ${FONT}`;
      const nameText = String(profileName || '').trim();
      ctx.fillText(fitCanvasText(ctx, L(`最近 30 天 · ${rangeText}${nameText ? ` · ${nameText}` : ''}`, `Last 30 days · ${rangeText}${nameText ? ` · ${nameText}` : ''}`), 800), M, 292);

      // 主视觉：累计时长（浅绿主卡）
      const heroY = 330;
      const heroH = 306;
      ctx.save();
      ctx.shadowColor = 'rgba(42,130,78,0.16)';
      ctx.shadowBlur = 40;
      ctx.shadowOffsetY = 18;
      const heroFill = ctx.createLinearGradient(M, heroY, RIGHT, heroY + heroH);
      heroFill.addColorStop(0, '#bdf4d0');
      heroFill.addColorStop(1, '#85dfa5');
      ctx.fillStyle = heroFill;
      drawRoundRect(ctx, M, heroY, RIGHT - M, heroH, 36);
      ctx.fill();
      ctx.restore();

      // 同心圆装饰
      ctx.save();
      drawRoundRect(ctx, M, heroY, RIGHT - M, heroH, 36);
      ctx.clip();
      ctx.strokeStyle = 'rgba(255,255,255,0.42)';
      ctx.lineWidth = 2;
      for (const radius of [132, 196, 262]) {
        ctx.beginPath();
        ctx.arc(RIGHT - 130, heroY + 34, radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      ctx.fillStyle = 'rgba(15,46,28,0.72)';
      ctx.font = `500 26px ${FONT}`;
      ctx.fillText(L('累计播放时长', 'TOTAL LISTENING TIME'), M + 48, heroY + 66);

      const hours = Number(summary.totalSeconds || 0) / 3600;
      const hoursText = hours >= 100 ? String(Math.round(hours)) : hours >= 10 ? String(Math.round(hours)) : hours.toFixed(1);
      ctx.fillStyle = HERO_INK;
      ctx.font = `700 132px ${FONT}`;
      ctx.fillText(hoursText, M + 44, heroY + 212);
      const hoursWidth = ctx.measureText(hoursText).width;
      ctx.font = `600 40px ${FONT}`;
      ctx.fillText(L('小时', 'hrs'), M + 44 + hoursWidth + 18, heroY + 206);

      const favArtist = mergeRankedRows(summary.topArtists || [], (item) => normalizeMusicMatchText(item.artist))[0]?.artist || L('暂无', 'None yet');
      ctx.font = `500 24px ${FONT}`;
      ctx.fillStyle = 'rgba(15,46,28,0.76)';
      ctx.fillText(fitCanvasText(ctx, L(`本月 ${Number(summary.month?.plays || 0)} 次播放 · 最常听 ${favArtist}`, `${Number(summary.month?.plays || 0)} plays this month · Most played ${favArtist}`), 700), M + 48, heroY + 268);

      // 三张统计卡
      const statY = 676;
      const statH = 152;
      const statW = 304;
      const gap = 20;
      const stats = [
        [Number(summary.plays || 0).toLocaleString(), L('次播放', 'plays')],
        [Number(summary.uniqueTracks || 0).toLocaleString(), L('首歌曲', 'songs')],
        [favArtist, L('最常听歌手', 'Top artist')],
      ];
      stats.forEach(([value, label], index) => {
        const x = M + index * (statW + gap);
        ctx.save();
        ctx.shadowColor = 'rgba(34,98,60,0.09)';
        ctx.shadowBlur = 24;
        ctx.shadowOffsetY = 10;
        ctx.fillStyle = '#ffffff';
        drawRoundRect(ctx, x, statY, statW, statH, 26);
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = ['#34b86d', '#0ea5e9', '#6fd99b'][index];
        ctx.beginPath();
        ctx.arc(x + 34, statY + 26, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = INK;
        ctx.font = `700 ${index === 2 ? 34 : 46}px ${FONT}`;
        ctx.fillText(fitCanvasText(ctx, value, statW - 56), x + 28, statY + 78);
        ctx.fillStyle = MUTED;
        ctx.font = `400 24px ${FONT}`;
        ctx.fillText(label, x + 28, statY + 120);
      });

      // 最近 7 天面积图
      const chartTitleY = 900;
      ctx.fillStyle = INK;
      ctx.font = `600 30px ${FONT}`;
      ctx.fillText(L('最近 7 天', 'Last 7 days'), M, chartTitleY);
      const weekTotal = (Array.isArray(summary.daily) ? summary.daily : []).reduce((sum, row) => sum + Number(row.plays || 0), 0);

      const daily = Array.isArray(summary.daily) ? summary.daily : [];
      const byDay = new Map(daily.map((row) => [String(row.day), row]));
      const weekLabels = EN_CARD ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] : ['日', '一', '二', '三', '四', '五', '六'];
      const points = [];
      for (let offset = 6; offset >= 0; offset -= 1) {
        const date = new Date(Date.now() - offset * 86400000 + 8 * 3600000);
        const key = date.toISOString().slice(0, 10);
        points.push({
          label: EN_CARD ? weekLabels[date.getUTCDay()] : `周${weekLabels[date.getUTCDay()]}`,
          value: Number(byDay.get(key)?.plays || 0),
        });
      }
      const top = 962;
      const bottom = 1102;
      const maxValue = Math.max(1, ...points.map((item) => item.value));
      const step = (RIGHT - M) / (points.length - 1);
      const coords = points.map((item, index) => ({
        x: M + index * step,
        y: bottom - (item.value / maxValue) * (bottom - top),
      }));

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(coords[0].x, bottom);
      coords.forEach((point, index) => {
        if (index === 0) {
          ctx.lineTo(point.x, point.y);
          return;
        }
        const prev = coords[index - 1];
        const midX = (prev.x + point.x) / 2;
        ctx.bezierCurveTo(midX, prev.y, midX, point.y, point.x, point.y);
      });
      ctx.lineTo(coords[coords.length - 1].x, bottom);
      ctx.closePath();
      const area = ctx.createLinearGradient(0, top, 0, bottom);
      area.addColorStop(0, 'rgba(110,224,152,0.34)');
      area.addColorStop(1, 'rgba(143,227,168,0.03)');
      ctx.fillStyle = area;
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      coords.forEach((point, index) => {
        if (index === 0) {
          ctx.moveTo(point.x, point.y);
          return;
        }
        const prev = coords[index - 1];
        const midX = (prev.x + point.x) / 2;
        ctx.bezierCurveTo(midX, prev.y, midX, point.y, point.x, point.y);
      });
      ctx.strokeStyle = GREEN;
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();

      coords.forEach((point, index) => {
        ctx.beginPath();
        ctx.arc(point.x, point.y, 9, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = GREEN;
        ctx.stroke();
        ctx.fillStyle = MUTED;
        ctx.font = `400 22px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(points[index].label, point.x, bottom + 40);
        ctx.fillStyle = INK;
        ctx.font = `600 22px ${FONT}`;
        ctx.fillText(String(points[index].value), point.x, point.y - 24);
      });
      ctx.textAlign = 'right';
      ctx.fillStyle = MUTED;
      ctx.font = `400 24px ${FONT}`;
      ctx.fillText(L(`共 ${weekTotal} 次播放`, `${weekTotal} plays total`), RIGHT, chartTitleY);
      ctx.textAlign = 'left';

      // 底部双栏
      const sectionY = 1206;
      const rowStart = 1262;
      const rowGap = 60;
      ctx.fillStyle = INK;
      ctx.font = `600 28px ${FONT}`;
      ctx.fillText(L('最常听歌手', 'Top artists'), M, sectionY);
      ctx.fillText(L('最常听歌曲', 'Top songs'), 560, sectionY);

      const artistColors = ['#34b86d', '#0ea5e9', '#6fd99b'];
      const artists = mergeRankedRows(summary.topArtists || [], (item) => normalizeMusicMatchText(item.artist)).slice(0, 3);
      artists.forEach((item, index) => {
        const y = rowStart + index * rowGap;
        ctx.beginPath();
        ctx.arc(M + 24, y - 9, 24, 0, Math.PI * 2);
        ctx.fillStyle = artistColors[index % artistColors.length];
        ctx.fill();
        ctx.fillStyle = CREAM;
        ctx.font = `600 22px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(String(item.artist || '?').slice(0, 1), M + 24, y);
        ctx.textAlign = 'left';
        ctx.fillStyle = INK;
        ctx.font = `600 26px ${FONT}`;
        const name = fitCanvasText(ctx, item.artist || L('未知歌手', 'Unknown artist'), 240);
        ctx.fillText(name, M + 64, y);
        const nameWidth = ctx.measureText(name).width;
        ctx.fillStyle = MUTED;
        ctx.font = `400 22px ${FONT}`;
        ctx.fillText(L(`${Number(item.plays || 0)} 次`, `${Number(item.plays || 0)} plays`), M + 64 + nameWidth + 14, y);
      });

      const tracks = mergeRankedRows(summary.topTracks || [], (item) => `${normalizeMusicMatchText(item.title)}|${normalizeMusicMatchText(item.artist)}`).slice(0, 3);
      tracks.forEach((item, index) => {
        const y = rowStart + index * rowGap;
        ctx.fillStyle = ACCENT;
        ctx.font = `700 22px ${FONT}`;
        ctx.fillText(`0${index + 1}`, 560, y);
        ctx.fillStyle = INK;
        ctx.font = `600 26px ${FONT}`;
        const title = fitCanvasText(ctx, item.title || L('未知歌曲', 'Unknown song'), 260);
        ctx.fillText(title, 606, y);
        const titleWidth = ctx.measureText(title).width;
        ctx.fillStyle = MUTED;
        ctx.font = `400 22px ${FONT}`;
        ctx.fillText(fitCanvasText(ctx, item.artist || '', RIGHT - 606 - titleWidth - 16), 606 + titleWidth + 14, y);
      });

      // 页脚
      ctx.strokeStyle = 'rgba(34,98,60,0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(M, 1392);
      ctx.lineTo(RIGHT, 1392);
      ctx.stroke();
      ctx.fillStyle = MUTED;
      ctx.font = `400 22px ${FONT}`;
      ctx.fillText('HALO MUSIC · music.zhoujun.dev', M, 1428);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#5e7366';
      ctx.fillText(L('把听过的歌，变成自己的时间线', 'Every song you’ve heard, on your own timeline.'), RIGHT, 1428);
      ctx.textAlign = 'left';

      // 斜向全卡水印
      drawInsightsWatermark(ctx, W, H, FONT, 'HALO MUSIC · music.zhoujun.dev');

      return { width: W, height: H };
    }

    function buildInsightsShareCard() {
      const summary = lastAccountSummary;
      if (!summary || !Number(summary.plays || 0)) {
        showToast('还没有听歌数据，先播放几首歌再来生成');
        return;
      }
      const canvas = document.createElement('canvas');
      drawInsightsCard(canvas, summary, state.profileName || '我的音乐');
      canvas.toBlob((blob) => {
        if (!blob) {
          showToast('分享卡生成失败，请稍后再试');
          return;
        }
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `halo-insights-${new Date().toISOString().slice(0, 10)}.png`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        showToast('分享卡已生成');
      }, 'image/png');
    }

    // 英文界面下，页脚内容页链接指向 /en/ 版本。
    function syncFooterLanguage(){
      const en=uiLang()==='en';
      document.querySelectorAll('footer .footer-link').forEach(link=>{
        const base=link.dataset.baseHref||link.getAttribute('href')||'';
        if(!base.startsWith('/'))return;
        if(!link.dataset.baseHref)link.dataset.baseHref=base;
        link.setAttribute('href',en?(base.startsWith('/en/')?base:`/en${base}`):(base.replace(/^\/en/,'')||'/'));
      });
    }

    // 语言切换后，榜单/推荐属于“按语言取不同数据”，必须清缓存重拉。
    function handleLanguageChange(){
      toplistCache={};
      toplistLoading={};
      toplistFailed={};
      recommendCache={tracks:[],basis:'',at:0};
      recommendFailed=false;
      recommendLoading=false;
      activeToplistChart='hot';
      syncFooterLanguage();
      renderToplistPage();
      renderMiniSearchList();
      renderPlaylistList();
      updateDownloadButtonState();
      updateQueueAddButtonLabel();
      if(isOfflinePageVisible())renderOfflineManager();
      updateSleepTimerUI();
      updateFloatingLyricsButton();
      updatePipLyrics();
      pushNativeLyrics(true);
      applyPipSettings();
      if(state.isAuthenticated&&dom.listeningSummary)loadAccountSummary?.();
    }

    // 缓存应用外壳，断网时 PWA / 桌面端也能打开并播放已下载的歌。
    function registerOfflineShell(){
      if(!('serviceWorker' in navigator))return;
      navigator.serviceWorker
        .register(`/sw.js?v=${encodeURIComponent(APP_VERSION)}`,{scope:'/'})
        .then(reg=>reg.update().catch(()=>{}))
        .catch(error=>console.warn('service worker registration failed',error));
    }

    // 公告弹框：只在有内容、且这则公告还没被关掉时弹出。
    function announcementDismissKey(announcement){
      return String(announcement?.updatedAt || announcement?.content || '');
    }
    function dismissAnnouncementModal(){
      try{
        const key=dom.announcementModal?.dataset.dismissKey||'';
        if(key)localStorage.setItem(ANNOUNCEMENT_STORAGE_KEY,key);
      }catch(e){}
      closeInfoModal(dom.announcementModal);
    }
    async function loadAnnouncementModal(){
      if(!dom.announcementModal)return;
      try{
        const response=await fetch('/api/announcement',{credentials:'same-origin'});
        if(!response.ok)return;
        const announcement=(await response.json())?.announcement;
        const content=String(announcement?.content||'').trim();
        if(!content)return;
        let dismissed='';
        try{dismissed=localStorage.getItem(ANNOUNCEMENT_STORAGE_KEY)||'';}catch(e){}
        if(dismissed===announcementDismissKey(announcement))return;
        dom.announcementModal.dataset.dismissKey=announcementDismissKey(announcement);
        dom.announcementContent.textContent=content;
        openInfoModal(dom.announcementModal);
      }catch(error){
        console.warn('load announcement failed',error);
      }
    }

    function init(){
      setupDOM();
      window.haloDesktop?.onFloatingLyricsState?.((next)=>{
        nativeLyricsVisible=Boolean(next?.visible);
        updateFloatingLyricsButton();
        if(nativeLyricsVisible)pushNativeLyrics(true);
      });
      window.haloDesktop?.getFloatingLyricsState?.().then((next)=>{
        nativeLyricsVisible=Boolean(next?.visible);
        updateFloatingLyricsButton();
        if(nativeLyricsVisible)pushNativeLyrics(true);
      }).catch(()=>{});
      document.addEventListener('halo:langchange',handleLanguageChange);
      syncFooterLanguage();
      try{applyTheme(localStorage.getItem(THEME_STORAGE_KEY)||'light');}catch(e){applyTheme('light');}
      setupParticles(() => audioLevel);
      setupRipple();
      setupEvents();
      setupMobileNavigation();
      setDesktopView(document.body.dataset.desktopView||'search');
      applyStaticText();
      loadPlayQueueFromStorage();
      renderPlaylistOptions();
      renderPlaylistList();
      renderMiniSearchList();
      updateBatchToolbar();
      // Paint the lyrics surface up front so an idle player shows its hint
      // instead of an empty void.
      renderLyrics();
      setPlaymodeUI();
      updateDesktopPlaybackVisual();
      updateSleepTimerUI();
      updateFloatingLyricsButton();
      dom.audio.volume=parseFloat(dom.volumeSlider.value);
      updateAuthUI();
      loadAnnouncementModal();
      updateDownloadButtonState();
      updateQueueAddButtonLabel();
      // 读取已下载索引后再渲染一次列表，给本地已有的歌补上“已下载”标记。
      loadOfflineIndex().then(()=>{
        renderPlaylistList();
        updateDownloadButtonState();
      });
      registerOfflineShell();
      // 争取持久化存储，降低系统清理离线缓存的概率（iOS 不支持时会静默跳过）。
      if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{});
      loadAuthSession();
      checkForAndroidUpdate();
      importSharedFromUrl();
    }

    document.addEventListener('DOMContentLoaded',init);
  })();
