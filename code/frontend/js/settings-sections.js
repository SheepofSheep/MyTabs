'use strict';

/* ════════════ 16. 设置：现代化分组导航与精简直观面板 ════════════ */
const isOptionsPage = () => document.documentElement.dataset.page === 'options';
const safePlaceClock = c => { if (typeof placeClock === 'function') placeClock(c); };
const safePlaceShortcuts = c => { if (typeof placeShortcuts === 'function') placeShortcuts(c); };

function wallHint() {
  const w = cfg().wallpaper, st = $('#wall-status');
  if (w.kind === 'local' && !wallObjectUrl) setStatus(st, '请选择一张本地图片。', '');
  else if (w.kind === 'remote' && !w.url) setStatus(st, '输入图片地址后点击「应用」。', '');
  else setStatus(st, '', '');
}
function buildWallpaper() {
  const swatches = h('div', { class: 'swatches', role: 'group', 'aria-label': t('settings.preset'), 'data-bind': 'wallpaper.preset', 'data-kind': 'wallpaper.kind' },
    ...WALLPAPERS.map(p => h('button', { type: 'button', class: 'swatch wp wp-' + p.id, 'aria-pressed': 'false', 'aria-label': p.name, title: p.name, 'data-value': p.id, onclick: () => commit(c => { c.wallpaper.kind = 'preset'; c.wallpaper.preset = p.id; }) })));
  const posGrid = h('div', { class: 'pos-grid', role: 'group', 'aria-label': t('settings.position'), 'data-bind': 'wallpaper.position' },
    ...WALLPAPER_POSITIONS.map(p => h('button', { type: 'button', class: 'pos-dot', 'aria-pressed': 'false', 'aria-label': p.label, title: p.label, 'data-value': p.value, onclick: () => commit(c => { c.wallpaper.position = p.value; }) })));
  const file = h('input', { type: 'file', class: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp', 'aria-label': t('settings.localImg') });
  file.addEventListener('change', async () => {
    const f = file.files[0]; file.value = ''; if (!f) return;
    const err = await setLocalWallpaper(f);
    setStatus($('#wall-status'), err || '已应用本地壁纸。', err ? 'error' : 'ok');
  });
  const urlInput = h('input', { class: 'input', type: 'text', inputmode: 'url', placeholder: 'https://example.com/wallpaper.jpg', 'aria-label': t('settings.remoteImg'), value: cfg().wallpaper.url });
  const applyUrl = () => {
    const v = urlInput.value.trim(), err = validateWallpaperUrl(v), st = $('#wall-status');
    if (err) { setStatus(st, '地址无效：' + err, 'error'); return; }
    setStatus(st, '正在加载图片…', '');
    probeImage(v).then(ok => {
      if (!ok) { setStatus(st, '图片加载失败，已保留当前壁纸。', 'error'); return; }
      commit(c => { c.wallpaper.url = v; c.wallpaper.kind = 'remote'; });
      setStatus(st, '已应用网络壁纸。', 'ok');
    });
  };
  urlInput.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); applyUrl(); } });
  const img = { when: 'wallpaper.kind', in: 'local,remote' };
  return [
    group(t('settings.groupBg'),
      row(t('settings.preset'), swatches),
      row(t('settings.kind'), segmented('wallpaper.kind', [
        { value: 'preset', label: t('settings.kindPreset') },
        { value: 'solid', label: t('settings.kindSolid') },
        { value: 'gradient', label: t('settings.kindGradient') },
        { value: 'local', label: t('settings.kindLocal') },
        { value: 'remote', label: t('settings.kindRemote') },
      ], () => wallHint())),
      row(t('settings.color'), color('wallpaper.color'), { when: 'wallpaper.kind', eq: 'solid' }),
      row(t('settings.colorStart'), color('wallpaper.color'), { when: 'wallpaper.kind', eq: 'gradient' }),
      row(t('settings.colorEnd'), color('wallpaper.color2'), { when: 'wallpaper.kind', eq: 'gradient' }),
      row(t('settings.angle'), slider('wallpaper.angle', { min: 0, max: 360, step: 15, unit: '°' }), { when: 'wallpaper.kind', eq: 'gradient' }),
      row(t('settings.localImg'), file, { when: 'wallpaper.kind', eq: 'local', hint: t('settings.localImgHint') }),
      row(t('settings.remoteImg'), h('div', { class: 'row__ctl' }, urlInput, h('button', { type: 'button', class: 'btn btn--sm', onclick: applyUrl }, t('settings.apply'))), { when: 'wallpaper.kind', eq: 'remote', hint: t('settings.remoteImgHint') }),
      h('p', { class: 'status', id: 'wall-status', role: 'status' })),
    group(t('settings.groupFit'),
      row(t('settings.fit'), segmented('wallpaper.fit', [
        { value: 'cover', label: t('settings.fitCover') },
        { value: 'contain', label: t('settings.fitContain') },
        { value: 'fill', label: t('settings.fitFill') },
        { value: 'none', label: t('settings.fitNone') },
      ]), img),
      row(t('settings.position'), posGrid, Object.assign({ hint: t('settings.positionHint') }, img)),
      row(t('settings.blur'), slider('wallpaper.blur', { min: 0, max: 24, step: 1, unit: 'px' }), img),
      row(t('settings.mask'), slider('wallpaper.mask', { min: 0, max: 80, step: 5, unit: '%', scale: 100 }), img),
      row(t('settings.brightness'), slider('wallpaper.brightness', { min: 40, max: 140, step: 5, unit: '%' }), img),
      row(t('settings.clockInk'), segmented('wallpaper.onWall', [
        { value: 'auto', label: t('settings.auto') },
        { value: 'ink', label: t('settings.inkDark') },
        { value: 'paper', label: t('settings.inkLight') },
      ]), img)),
    group(t('settings.groupReset'), h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', onclick: async () => { await clearLocalWallpaper(); commit(c => { c.wallpaper = defaultConfig().wallpaper; }); setStatus($('#wall-status'), t('settings.resetWallOk'), 'ok'); } }, t('settings.resetWall')))),
  ];
}
function buildSearch() {
  return [
    groupWithHelp(t('settings.groupEngines'), 'search-prefix',
      h('div', { class: 'engine-list', id: 'engine-rows' }),
      h('div', { class: 'panel__foot' },
        h('span', { class: 'panel__foot-note' }, t('settings.enginesFoot')),
        h('button', { type: 'button', class: 'btn btn--outline btn--sm', onclick: () => openEngineEditor(null) }, icon('plus', 15), t('settings.addEngine')))),
    group(t('settings.groupRouting'),
      row(t('settings.defaultEngine'), Object.assign(select('defaultEngineId', []), { id: 'default-engine' }), { hint: t('settings.defaultEngineHint') }),
      row(t('settings.directUrlMode'), segmented('search.openMode', OPEN_MODES.map(m => ({ value: m, label: modeLabel(m) }))))),
    group(t('settings.groupSearchBox'),
      row(t('settings.showSearch'), toggle('search.show'), { hint: t('settings.showSearchHint') }),
      row(t('settings.engineDisplay'), segmented('search.engineDisplay', [
        { value: 'full', label: t('settings.engineDisplayFull') },
        { value: 'compact', label: t('settings.engineDisplayCompact') },
        { value: 'off', label: t('settings.engineDisplayOff') },
      ], c => { c.search.showEngine = c.search.engineDisplay !== 'off'; }), { hint: t('settings.engineDisplayHint') }),
      row(t('settings.settingsEntry'), segmented('appearance.settingsEntry', [
        { value: 'search', label: t('settings.entrySearch') },
        { value: 'corner', label: t('settings.entryCorner') },
        { value: 'hidden', label: t('settings.entryHidden') },
      ], c => { if (c.appearance.settingsEntry === 'hidden') setStatus($('#settings-status'), t('settings.entryHiddenNotice'), ''); }), { hint: t('settings.entryHint') }),
      row(t('settings.showGo'), toggle('search.showGo'), { hint: t('settings.showGoHint') }),
      row(t('settings.searchWidth'), slider('search.width', { min: 320, max: 1200, step: 20, unit: 'px' })),
      row(t('settings.searchRadius'), slider('search.radius', { min: 0, max: 28, step: 2, unit: 'px' })),
      row(t('settings.searchOpacity'), slider('search.opacity', { min: 40, max: 100, step: 5, unit: '%' })),
      row(t('settings.searchPlaceholder'), text('search.placeholder'))),
  ];
}
function buildLabelColorPicker() {
  const applyCustomHex = hex => {
    commit(c => {
      c.shortcuts.labelColorMode = 'custom';
      c.shortcuts.labelColor = hex.toLowerCase();
    });
  };
  const presetBtn = (id, label, dotStyle, onClick) => h('button', {
    type: 'button',
    class: 'color-chip',
    'data-label-preset': id,
    'aria-pressed': 'false',
    onclick: onClick,
  }, h('span', { class: 'color-chip__dot', style: dotStyle, 'aria-hidden': 'true' }), label);

  const colorNative = h('input', {
    type: 'color',
    class: 'color',
    id: 'sc-label-color',
    'aria-label': t('settings.colorCustom'),
    oninput: e => applyCustomHex(e.target.value),
  });
  const mkChan = (id, ch) => {
    const inp = h('input', {
      type: 'number',
      id,
      min: '0',
      max: '255',
      step: '1',
      inputmode: 'numeric',
      'aria-label': ch,
    });
    inp.addEventListener('input', () => {
      const r = Number($('#sc-label-r').value);
      const g = Number($('#sc-label-g').value);
      const b = Number($('#sc-label-b').value);
      if ([r, g, b].every(n => Number.isFinite(n))) applyCustomHex(rgbToHex(r, g, b));
    });
    return h('label', { class: 'rgb-field', for: id }, ch, inp);
  };
  return h('div', { class: 'color-picker-block' },
    h('div', { class: 'color-presets', role: 'group', 'aria-label': t('settings.labelColor') },
      presetBtn('auto', t('settings.colorAuto'), { background: 'linear-gradient(135deg,#fff 50%,#111316 50%)' }, () => commit(c => { c.shortcuts.labelColorMode = 'auto'; })),
      presetBtn('white', t('settings.colorWhite'), { background: '#ffffff' }, () => applyCustomHex('#ffffff')),
      presetBtn('black', t('settings.colorBlack'), { background: '#111316' }, () => applyCustomHex('#111316'))),
    h('div', { class: 'rgb-bar' },
      colorNative,
      mkChan('sc-label-r', 'R'),
      mkChan('sc-label-g', 'G'),
      mkChan('sc-label-b', 'B'),
      h('span', { class: 'rgb-hex', id: 'sc-label-hex' }, '#111316')));
}
function buildShortcuts() {
  const labelPreview = h('div', { class: 'label-preview', id: 'label-preview', 'aria-hidden': 'true' },
    h('div', { class: 'label-preview__half label-preview__half--light' },
      h('span', { class: 'label-preview__icon' }, icon('compass', 20)),
      h('span', { class: 'label-preview__sample' }, '示例网站 · GitHub'),
      h('span', { class: 'label-preview__cap' }, t('settings.labelPreviewLight'))),
    h('div', { class: 'label-preview__half label-preview__half--dark' },
      h('span', { class: 'label-preview__icon' }, icon('sparkles', 20)),
      h('span', { class: 'label-preview__sample' }, '示例网站 · GitHub'),
      h('span', { class: 'label-preview__cap' }, t('settings.labelPreviewDark'))));

  return [
    group(t('settings.groupDisplay'),
      row(t('settings.scMode'), segmented('shortcuts.mode', [{ value: 'hidden', label: t('settings.scModeHidden') }, { value: 'always', label: t('settings.scModeAlways') }], c => { c.layout.preset = 'custom'; safePlaceShortcuts(c); })),
      row(t('settings.scOpenMode'), segmented('shortcuts.openMode', OPEN_MODES.map(m => ({ value: m, label: modeLabel(m) })))),
      row(t('settings.scShowNames'), toggle('shortcuts.showNames'))),
    groupWithHelp(t('settings.groupPlacement'), 'shortcut-placement',
      row(t('settings.placementMode'), segmented('shortcuts.placement', [
        { value: 'auto', label: t('settings.placeAuto') },
        { value: 'grid', label: t('settings.placeGrid') },
        { value: 'free', label: t('settings.placeFree') },
      ]), { hint: t('settings.placementHint') }),
      row(t('settings.showGrid'), toggle('shortcuts.showGrid'), { when: 'shortcuts.placement', eq: 'grid', hint: t('settings.showGridHint') }),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'btn btn--outline btn--sm', onclick: () => {
          if (typeof snapshot === 'function') snapshot();
          commit(c => { c.shortcuts.items = tidyPositions(c.shortcuts.items); });
          if (typeof showUndo === 'function') showUndo(t('settings.tidyDone'));
          else notify(t('settings.tidyDone'));
        } }, icon('align', 15), t('settings.tidyPositions')))),
    group(t('settings.groupLabelStyle'),
      labelPreview,
      row(t('settings.labelColor'), buildLabelColorPicker()),
      row(t('settings.labelBold'), toggle('shortcuts.labelBold'), { hint: t('settings.labelBoldHint') }),
      row(t('settings.labelStroke'), segmented('shortcuts.labelStroke', [
        { value: 'none', label: t('settings.strokeNone') },
        { value: 'auto', label: t('settings.strokeAuto') },
        { value: 'dark', label: t('settings.strokeDark') },
        { value: 'light', label: t('settings.strokeLight') },
      ])),
      row(t('settings.labelShadow'), toggle('shortcuts.labelShadow'))),
    group(t('settings.groupScLook'),
      row(t('settings.iconSize'), slider('shortcuts.iconSize', { min: 32, max: 72, step: 4, unit: 'px' })),
      row(t('settings.iconRadius'), slider('shortcuts.iconRadius', { min: 0, max: 24, step: 2, unit: 'px' })),
      row(t('settings.gap'), slider('shortcuts.gap', { min: 8, max: 32, step: 4, unit: 'px' })),
      row(t('settings.cols'), slider('shortcuts.cols', { min: 3, max: 10, step: 1, unit: t('settings.colsUnit') }))),
    group(t('settings.groupScIcon'),
      row(t('settings.brandIcons'), toggle('shortcuts.brandIcons'), { hint: t('settings.brandIconsHint') }),
      row(t('settings.originFetch'), (() => {
        const b = h('button', {
          type: 'button',
          class: 'switch',
          role: 'switch',
          'aria-checked': String(!!cfg().shortcuts.originFetch),
          'data-bind': 'shortcuts.originFetch',
          disabled: !Platform.isExtension,
          onclick: async () => {
            if (!Platform.isExtension) return;
            const next = !cfg().shortcuts.originFetch;
            if (next) {
              const granted = await Platform.requestOriginFetchPermission();
              if (!granted) {
                setStatus($('#settings-status'), t('settings.originFetchDenied'), 'error');
                return;
              }
              commit(c => { c.shortcuts.originFetch = true; });
              if (typeof FaviconQueue !== 'undefined' && FaviconQueue.clearNegativeCache) await FaviconQueue.clearNegativeCache();
              setStatus($('#settings-status'), t('settings.originFetchEnabled'), 'ok');
            } else {
              commit(c => { c.shortcuts.originFetch = false; });
              await Platform.revokeOriginFetchPermission();
            }
          },
        });
        return b;
      })(), { hint: Platform.isExtension ? t('settings.originFetchHint') : t('settings.originFetchWebOnly') }),
      row(t('settings.iconSource'), segmented('shortcuts.iconSource', [
        { value: 'auto', label: t('settings.iconSourceAuto') },
        { value: 'letter', label: t('settings.iconSourceLetter') },
        { value: 'site', label: t('settings.iconSourceSite') },
        { value: 'thirdparty', label: t('settings.iconSourceThird') },
      ]), { hint: t('settings.iconSourceHint') }),
      row(t('settings.thirdParty'), select('shortcuts.thirdPartyFavicon', THIRD_PARTY_FAVICONS), { when: 'shortcuts.iconSource', eq: 'thirdparty', hint: t('settings.thirdPartyHint') }),
      row(t('settings.customFaviconTpl'), (() => {
        const inp = h('input', {
          class: 'input',
          type: 'text',
          inputmode: 'url',
          placeholder: 'https://favicon.im/{host}?larger=true',
          value: cfg().shortcuts.customFaviconTemplate || '',
          'data-bind': 'shortcuts.customFaviconTemplate',
        });
        inp.addEventListener('change', () => {
          const val = inp.value.trim();
          const err = typeof validateFaviconTemplate === 'function' ? validateFaviconTemplate(val) : null;
          inp.setAttribute('aria-invalid', err ? 'true' : 'false');
          if (err) { setStatus($('#settings-status'), err, 'error'); return; }
          setStatus($('#settings-status'), '', '');
          commit(c => { c.shortcuts.customFaviconTemplate = val; });
        });
        return inp;
      })(), { when: 'shortcuts.thirdPartyFavicon', eq: 'custom', hint: t('settings.customFaviconHint') }),
      row(t('settings.fallbackStyle'), segmented('shortcuts.fallbackStyle', [
        { value: 'emblem', label: t('settings.fallbackEmblem') },
        { value: 'monogram', label: t('settings.fallbackMonogram') },
        { value: 'glyph', label: t('settings.fallbackGlyph') },
      ])),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'btn btn--outline btn--sm', onclick: async () => {
          if (typeof FaviconQueue !== 'undefined' && FaviconQueue.clearNegativeCache) await FaviconQueue.clearNegativeCache();
          renderShortcuts();
          notify(t('settings.clearFailCacheDone'));
        } }, icon('refresh', 14), t('settings.clearFailCache')))),
    group(t('settings.groupOrganize'),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'btn', onclick: () => { if (isOptionsPage()) location.assign('./index.html#shortcuts'); else { $('#settings').close(); openBoard(); } } }, icon('grid', 16), t('settings.openBoard')),
        h('button', { type: 'button', class: 'btn', onclick: () => setSection('data') }, icon('upload', 16), t('settings.goImport')))),
  ];
}
function buildLayout() {
  const card = (id, name) => h('button', { type: 'button', class: 'preset', 'data-preset': id, 'aria-pressed': 'false' }, h('span', { class: 'preset__art', 'aria-hidden': 'true' }, h('i'), h('i')), name);
  const dock = h('button', { type: 'button', class: 'switch', role: 'switch', 'aria-checked': 'false', 'data-bind': 'shortcuts.mode', 'data-on': 'always', onclick: () => commit(c => { c.shortcuts.mode = c.shortcuts.mode === 'always' ? 'hidden' : 'always'; c.layout.preset = 'custom'; safePlaceShortcuts(c); }) });
  return [
    group(t('settings.groupPresets'),
      h('div', { class: 'presets', role: 'group', 'aria-label': t('settings.groupPresets') }, card('minimal', t('preset.minimal')), card('time', t('preset.time')), card('dock', t('preset.dock')))),
    group(t('settings.groupWidgets'), row(t('settings.widgetSearch'), toggle('search.show')), row(t('settings.widgetClock'), toggle('clock.show', safePlaceClock)), row(t('settings.widgetDock'), dock)),
    group(t('settings.groupEdit'),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'btn btn--primary', onclick: () => { if (isOptionsPage()) location.assign('./index.html#edit'); else { $('#settings').close(); setEditMode(true); } } }, icon('layout', 16), t('settings.enterEdit')),
        h('button', { type: 'button', class: 'btn', onclick: () => { commit(c => { c.layout = defaultConfig().layout; }); announce('已恢复默认位置'); } }, t('settings.resetLayout')))),
  ];
}
function buildInteractions() {
  const conflicts = detectInteractionConflicts(cfg().interactions);
  const unknownByKey = new Map(conflicts.unknown.map(u => [u.key, u.actionId]));
  const baseOptions = ACTIONS.map(a => ({ value: a.id, label: t(a.id === null ? 'action.none' : 'action.' + a.id) }));
  const triggerRows = TRIGGERS.map(tr => {
    const unk = unknownByKey.get(tr.key);
    const opts = unk ? [{ value: unk, label: t('settings.unknownAction', { id: unk }) }, ...baseOptions] : baseOptions;
    const hint = tr.hint ? t('trigger.' + tr.key + '.hint') : undefined;
    const sel = select('interactions.' + tr.key, opts, () => { if (unk) rebuildSettings(); });
    return row(t('trigger.' + tr.key), sel, { hint });
  });
  const banner = conflicts.unknown.length
    ? h('div', { class: 'banner', role: 'alert' }, icon('alert', 16), h('span', null, t('settings.unknownActionBanner', { n: conflicts.unknown.length })))
    : null;
  return [
    groupWithHelp(t('settings.groupTriggers'), 'interactions',
      banner,
      ...triggerRows,
      h('div', { class: 'panel__foot' },
        h('span', { class: 'panel__foot-note' }, '全部触发器均可设为「不绑定」'),
        h('button', { type: 'button', class: 'btn btn--outline btn--sm', onclick: () => { commit(c => { c.interactions = defaultConfig().interactions; }); rebuildSettings(); } }, t('settings.resetInt')))),
  ];
}
function buildAppearance() {
  const accents = h('div', { class: 'swatches', role: 'group', 'aria-label': t('settings.accent'), 'data-bind': 'appearance.accent' },
    ...ACCENTS.map(a => h('button', { type: 'button', class: 'swatch', style: { '--accent': a.color }, 'aria-pressed': 'false', 'aria-label': a.name, title: a.name, 'data-value': a.id, onclick: () => commit(c => { c.appearance.accent = a.id; }) })));
  return [
    group(t('settings.groupAppearance'),
      row(t('settings.theme'), segmented('appearance.theme', [{ value: 'system', label: t('settings.themeSystem') }, { value: 'light', label: t('settings.themeLight') }, { value: 'dark', label: t('settings.themeDark') }])),
      row(t('settings.accent'), accents),
      row(t('settings.surface'), segmented('appearance.surfaceStyle', [{ value: 'glass', label: t('settings.surfaceGlass') }, { value: 'solid', label: t('settings.surfaceSolid') }, { value: 'outline', label: t('settings.surfaceOutline') }])),
      row(t('settings.locale'), segmented('appearance.locale', LOCALE_OPTIONS, () => { setTimeout(() => { if (typeof applyI18n === 'function') applyI18n(); rebuildSettings(); }, 0); }))),
    group(t('settings.groupMotion'),
      row(t('settings.springMotion'), toggle('appearance.springMotion')),
      row(t('settings.reduceMotion'), segmented('appearance.motion', [{ value: 'system', label: t('settings.motionSystem') }, { value: 'reduce', label: t('settings.motionReduce') }]))),
    group(t('settings.groupClock'),
      row(t('settings.clockShow'), toggle('clock.show', safePlaceClock)),
      row(t('settings.clockDate'), toggle('clock.showDate')),
      row(t('settings.clock12'), toggle('clock.hour12')),
      row(t('settings.clockSec'), toggle('clock.seconds')),
      row(t('settings.clockDateFmt'), segmented('clock.dateFormat', [{ value: 'long', label: t('settings.dateLong') }, { value: 'short', label: t('settings.dateShort') }, { value: 'numeric', label: t('settings.dateNumeric') }])),
      row(t('settings.clockPos'), segmented('clock.position', [{ value: 'above', label: t('settings.posAbove') }, { value: 'below', label: t('settings.posBelow') }], safePlaceClock)),
      row(t('settings.clockFont'), segmented('clock.font', [{ value: 'sans', label: t('settings.fontSans') }, { value: 'serif', label: t('settings.fontSerif') }, { value: 'mono', label: t('settings.fontMono') }]))),
  ];
}
let configUndo = null, importLocalUndo = null;
async function undoConfig() {
  if (!configUndo) return;
  if (state.revision !== configUndo.revision + 1) {
    const ok = await confirmDialog({ title: '撤销恢复？', text: '此后还有其他修改，撤销会一并丢弃这些修改。', actions: [{ value: 'cancel', label: t('editor.cancel'), autofocus: true }, { value: 'ok', label: t('board.undo'), kind: 'danger' }] });
    if (ok !== 'ok') return;
  }
  const prev = configUndo.config; configUndo = null;
  commit(c => { Object.assign(c, prev); });
  rebuildSettings();
  setStatus($('#cfg-status'), '已撤销。', 'ok');
}
async function undoImportAction() {
  if (typeof undoLast === 'function' && typeof undo !== 'undefined' && undo) { await undoLast(); return; }
  if (!importLocalUndo) return;
  if (state.revision !== importLocalUndo.revision + 1) {
    const ok = await confirmDialog({ title: '撤销导入？', text: '此后还有其他修改，撤销会一并丢弃这些修改。', actions: [{ value: 'cancel', label: t('editor.cancel'), autofocus: true }, { value: 'ok', label: t('board.undo'), kind: 'danger' }] });
    if (ok !== 'ok') return;
  }
  const items = importLocalUndo.items; importLocalUndo = null;
  commit(c => { c.shortcuts.items = items; });
  setStatus($('#import-status'), '已撤销，快捷方式恢复到导入之前。', 'ok');
}
function buildData() {
  const ta = h('textarea', { class: 'input', rows: 7, spellcheck: 'false', placeholder: t('settings.importPlaceholder'), 'aria-label': '快捷方式 JSON' });
  const file = h('input', { type: 'file', class: 'file', accept: '.json,application/json', 'aria-label': '选择快捷方式 JSON 文件' });
  const summary = h('div', { class: 'import__summary' });
  const warnBox = h('div', { class: 'import__warn', role: 'alert' });
  const list = h('ul', { class: 'import__list' });
  const onlyValid = h('input', { type: 'checkbox', id: 'only-valid' });
  const modeSel = h('select', { class: 'select', 'aria-label': t('settings.importMode') }, h('option', { value: 'merge' }, t('settings.modeMerge')), h('option', { value: 'overwrite' }, t('settings.modeOverwrite')));
  const ack = h('input', { type: 'checkbox', id: 'ack-overwrite' });
  const ackRow = h('label', { class: 'check', for: 'ack-overwrite' }, ack, t('settings.ackOverwrite'));
  const btnImport = h('button', { type: 'button', class: 'btn btn--primary', disabled: true }, t('settings.doImport'));
  const status = h('p', { class: 'status', id: 'import-status', role: 'status' });
  let plan = null, planRevision = null;
  const preview = () => {
    plan = null; planRevision = null; summary.dataset.kind = ''; warnBox.textContent = ''; list.replaceChildren();
    const rawText = ta.value;
    if (!rawText.trim()) { summary.textContent = '粘贴 JSON 或选择文件后点击「检查预览」。'; btnImport.disabled = true; return; }
    const res = parseImport(rawText);
    if (res.fatal) { summary.textContent = '无法导入：' + res.fatal; summary.dataset.kind = 'error'; btnImport.disabled = true; return; }
    const mode = modeSel.value;
    plan = planImport(res.entries, cfg().shortcuts.items, mode);
    planRevision = state.revision;
    const parts = ['新增 ' + plan.newCount + ' 个网址'];
    if (plan.folderCount) parts.push('文件夹 ' + plan.folderCount + ' 个（新建 ' + plan.newFolderCount + ' / 合并 ' + plan.mergedFolderCount + '）');
    parts.push('跳过重复 ' + plan.dupCount + ' 个');
    if (res.errors.length) parts.push('出错 ' + res.errors.length + ' 项');
    summary.textContent = parts.join(' · ') + (mode === 'overwrite' ? '（将替换全部现有快捷方式）' : '');
    if (res.warnings && res.warnings.length) {
      warnBox.textContent = '安全提醒：检测到 ' + res.warnings.length + ' 条网址疑似含凭据参数（' + res.warnings.slice(0, 3).map(w => w.ptr + ' [' + w.params.join(',') + ']').join('，') + '），请核对后再导入。';
    }
    for (const e of res.errors.slice(0, 8)) list.append(h('li', null, h('code', null, e.ptr), ' ' + e.msg));
    if (res.errors.length > 8) list.append(h('li', null, '…还有 ' + (res.errors.length - 8) + ' 个错误'));
    for (const titleItem of plan.addedTitles.slice(0, 8)) list.append(h('li', null, '＋ ' + titleItem));
    if (plan.addedTitles.length > 8) list.append(h('li', null, '…还有 ' + (plan.addedTitles.length - 8) + ' 项'));
    ackRow.hidden = mode !== 'overwrite';
    btnImport.disabled = (res.errors.length > 0 && !onlyValid.checked) || (plan.newCount === 0 && plan.newFolderCount === 0) || (mode === 'overwrite' && !ack.checked);
  };
  ta.addEventListener('input', () => { status.textContent = ''; });
  for (const el of [onlyValid, modeSel, ack]) el.addEventListener('change', preview);
  file.addEventListener('change', async () => {
    const f = file.files[0]; file.value = ''; if (!f) return;
    if (f.size > LIMITS.bytes) { setStatus(status, '文件超过 2 MiB 上限。', 'error'); return; }
    ta.value = await f.text(); status.textContent = ''; preview();
  });
  btnImport.addEventListener('click', async () => {
    if (!plan) return;
    const snapItems = clone(cfg().shortcuts.items), snapRev = state.revision;
    if (typeof snapshot === 'function') snapshot();
    else importLocalUndo = { items: snapItems, revision: snapRev };
    const grid = typeof activeGrid === 'function' ? activeGrid() : null;
    const before = grid ? captureRects(grid) : null;
    const n = plan.newCount, replace = plan.replace, currentPlan = plan;
    const result = await commitWithRevision(planRevision, c => { c.shortcuts.items = applyPlan(currentPlan, c.shortcuts.items); });
    if (!result.ok) {
      if (result.conflict) {
        setStatus(status, '配置已在其他标签页更新，已刷新预览，请再次确认。', 'error');
        preview();
      } else {
        setStatus(status, '导入失败：' + (result.error || '存储写入异常'), 'error');
      }
      return;
    }
    if (before) playFlip(grid, before);
    const msg = '已导入 ' + n + ' 个网址' + (replace ? '（已替换原有快捷方式）' : '') + '。';
    setStatus(status, msg, 'ok', { label: t('board.undo'), run: undoImportAction });
    ta.value = ''; preview();
    announce(msg);
  });
  const fill = (rawText, label) => () => { ta.value = rawText; status.textContent = ''; preview(); announce(label); };

  const includeAssets = h('input', { type: 'checkbox', id: 'backup-assets' });
  const cfgFile = h('input', { type: 'file', class: 'file', accept: '.json,application/json', 'aria-label': '选择完整配置备份' });
  cfgFile.addEventListener('change', async () => {
    const f = cfgFile.files[0]; cfgFile.value = ''; if (!f) return;
    const st = $('#cfg-status');
    const parsed = parseFullBackup(await f.text());
    if (!parsed.ok) { setStatus(st, parsed.error || '不是有效的备份文件。', 'error'); return; }
    const next = parsed.config;
    const assetNote = parsed.assetCount ? '（含 ' + parsed.assetCount + ' 张本地图片）' : '';
    const ok = await confirmDialog({
      title: '恢复完整备份？',
      text: '将替换当前全部设置（' + next.shortcuts.items.length + ' 项快捷方式、' + next.engines.length + ' 个搜索引擎）' + assetNote + '。',
      actions: [{ value: 'cancel', label: t('editor.cancel'), autofocus: true }, { value: 'ok', label: '恢复', kind: 'primary' }],
    });
    if (ok !== 'ok') return;
    if (parsed.assetCount) {
      const restored = await restoreBackupAssets(parsed.assets);
      if (!restored.ok) { setStatus(st, '恢复图片失败：' + (restored.error || ''), 'error'); return; }
    }
    configUndo = { config: clone(cfg()), revision: state.revision };
    commit(c => { Object.assign(c, next); });
    if (next.wallpaper.kind === 'local') loadLocalWall();
    rebuildSettings();
    setStatus($('#cfg-status'), '已恢复完整备份。', 'ok', { label: t('board.undo'), run: undoConfig });
  });
  return [
    groupWithHelp(t('settings.groupMigrate'), 'json-import',
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'btn btn--sm', onclick: () => copyText(AI_PROMPT, '已复制 AI 转换提示词。') }, t('settings.copyPrompt')),
        h('button', { type: 'button', class: 'btn btn--sm', onclick: () => copyText(EXAMPLE_DOC, '已复制格式示例。') }, t('settings.copyExample')),
        h('button', { type: 'button', class: 'btn btn--sm', onclick: () => download('shortcuts-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(exportShortcuts(cfg().shortcuts.items), null, 2)) }, icon('download', 16), t('settings.exportSc'))),
      h('details', { class: 'disclosure' },
        h('summary', null, t('settings.importSummaryToggle')),
        h('div', { class: 'disclosure__body' },
          ta,
          h('div', { class: 'actions' },
            file,
            h('button', { type: 'button', class: 'btn btn--sm', onclick: () => preview() }, t('settings.preview')),
            h('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: fill(EXAMPLE_DOC, '已填入示例。') }, t('settings.fillExample')),
            h('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: fill(EXAMPLE_BAD, '已填入错误示例。') }, t('settings.fillBad'))),
          h('div', { class: 'import' }, summary, warnBox, list,
            h('div', { class: 'row' }, h('div', { class: 'row__text' }, h('div', { class: 'row__label' }, t('settings.importMode'))), h('div', { class: 'row__ctl' }, modeSel)),
            h('label', { class: 'check', for: 'only-valid' }, onlyValid, t('settings.onlyValid')),
            ackRow,
            h('div', { class: 'actions' }, btnImport)),
          status))),
    group(t('settings.groupBackup'),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'btn btn--sm', onclick: async () => {
          let assets = null;
          if (includeAssets.checked) {
            const collected = await collectBackupAssets(cfg());
            if (!collected.ok) { setStatus($('#cfg-status'), collected.error || '打包本地图片失败', 'error'); return; }
            assets = collected.assets;
          }
          const backup = buildFullBackup(cfg(), assets);
          download('startpage-config-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(backup, null, 2));
          setStatus($('#cfg-status'), backup.includesAssets ? '已导出含本地图片的完整备份。' : '已导出完整备份。', 'ok');
        } }, icon('download', 16), t('settings.exportFull')),
        cfgFile),
      h('label', { class: 'check', for: 'backup-assets', style: { margin: '8px 16px 12px' } }, includeAssets, t('settings.includeAssets')),
      h('p', { class: 'status', id: 'cfg-status', role: 'status' })),
    group(t('settings.groupReset'),
      h('div', { class: 'stat-strip', id: 'data-status' }),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn btn--danger', onclick: async () => {
        const ok = await confirmDialog({ title: '恢复出厂设置？', text: '将清除全部自定义配置与快捷方式，恢复到初始状态（支持撤销）。', actions: [{ value: 'cancel', label: t('editor.cancel'), autofocus: true }, { value: 'ok', label: t('settings.resetAll'), kind: 'danger' }] });
        if (ok !== 'ok') return;
        configUndo = { config: clone(cfg()), revision: state.revision };
        await clearLocalWallpaper();
        commit(c => { Object.assign(c, defaultConfig()); });
        rebuildSettings();
        setStatus($('#cfg-status'), '已恢复出厂设置。', 'ok', { label: t('board.undo'), run: undoConfig });
      } }, t('settings.resetAll')))),
  ];
}

const SECTION_GROUPS = [
  {
    labelKey: 'nav.groupInterface',
    items: [
      { id: 'wallpaper', labelKey: 'nav.wallpaper', subKey: 'sub.wallpaper', icon: 'image', build: buildWallpaper },
      { id: 'appearance', labelKey: 'nav.appearance', subKey: 'sub.appearance', icon: 'palette', build: buildAppearance },
      { id: 'layout', labelKey: 'nav.layout', subKey: 'sub.layout', icon: 'layout', build: buildLayout },
    ],
  },
  {
    labelKey: 'nav.groupFeatures',
    items: [
      { id: 'search', labelKey: 'nav.search', subKey: 'sub.search', icon: 'search', badgeId: 'nav-badge-search', build: buildSearch },
      { id: 'shortcuts', labelKey: 'nav.shortcuts', subKey: 'sub.shortcuts', icon: 'grid', badgeId: 'nav-badge-shortcuts', build: buildShortcuts },
      { id: 'interactions', labelKey: 'nav.interactions', subKey: 'sub.interactions', icon: 'pointer', badgeId: 'nav-badge-interactions', badgeWarn: true, build: buildInteractions },
    ],
  },
  {
    labelKey: 'nav.groupManage',
    items: [
      { id: 'data', labelKey: 'nav.data', subKey: 'sub.data', icon: 'database', build: buildData },
    ],
  },
];
const SECTIONS = SECTION_GROUPS.flatMap(g => g.items);

let currentSection = 'wallpaper';
function setSection(id) {
  currentSection = id;
  for (const b of $$('#rail button')) b.setAttribute('aria-current', String(b.dataset.sec === id));
  for (const s of $$('#pane > section')) s.hidden = s.dataset.sec !== id;
  const pane = $('#pane');
  if (pane) pane.scrollTop = 0;
}
function buildSettings() {
  const rail = $('#rail'), pane = $('#pane');
  if (!rail || !pane) return;
  rail.replaceChildren(...SECTION_GROUPS.map(g =>
    h('div', { class: 'rail__group' },
      h('div', { class: 'rail__heading' }, t(g.labelKey)),
      ...g.items.map(s => h('button', {
        type: 'button',
        'data-sec': s.id,
        'aria-current': String(s.id === currentSection),
        onclick: () => setSection(s.id),
      },
        icon(s.icon, 17),
        h('span', { class: 'rail__label' }, t(s.labelKey)),
        s.badgeId && h('span', { class: 'rail__badge' + (s.badgeWarn ? ' rail__badge--warn' : ''), id: s.badgeId, hidden: !!s.badgeWarn }))))));

  pane.replaceChildren(...SECTIONS.map(s =>
    h('section', { 'data-sec': s.id, 'aria-labelledby': 'sec-' + s.id, hidden: s.id !== currentSection },
      h('header', { class: 'pane__head' },
        h('div', null,
          h('h2', { class: 'pane__title', id: 'sec-' + s.id }, t(s.labelKey)),
          h('p', { class: 'pane__sub' }, t(s.subKey)))),
      ...s.build())));
  renderEngineList();
  syncControls(document.documentElement);
}
function rebuildSettings() {
  buildSettings();
  const pane = $('#pane');
  if (pane) pane.focus({ preventScroll: true });
}
function openSettings(section) {
  if (section) setSection(section);
  const d = $('#settings');
  if (!d || d.open) return;
  d.showModal();
  $('#pane').focus({ preventScroll: true });
  document.documentElement.dataset.drawer = 'open';
}

/* 复制与下载：模态对话框打开时把临时节点挂在对话框内，避免落在 inert 区域 */
const overlayHost = () => $('dialog[open]:modal') || document.body;
async function copyText(rawText, okMsg) {
  try { await navigator.clipboard.writeText(rawText); notify(okMsg); return; } catch (e) { /* 退回到选区复制 */ }
  const ta = h('textarea', { style: { position: 'fixed', left: '0', top: '0', opacity: '0' }, 'aria-hidden': 'true' });
  ta.value = rawText; overlayHost().append(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
  ta.remove();
  notify(ok ? okMsg : '复制失败，请手动选择复制。', ok ? 'info' : 'error');
}
function download(name, rawText) {
  const url = URL.createObjectURL(new Blob([rawText], { type: 'application/json;charset=utf-8' }));
  const a = h('a', { href: url, download: name });
  overlayHost().append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
