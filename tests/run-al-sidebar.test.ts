import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

const layout = readFileSync(new URL('../src/widgets/common/AppLayout.tsx', import.meta.url), 'utf8');
const header = readFileSync(new URL('../src/widgets/common/Header.tsx', import.meta.url), 'utf8');

test('AO desktop rail opens temporarily on mouse hover; only pinned state changes content offsets', () => {
  assert.match(layout, /onPointerEnter=\{event =>/);
  assert.match(layout, /event.pointerType==='mouse'/);
  assert.match(layout, /onPointerLeave=\{\(\) => setDesktopHoverOpen\(false\)\}/);
  assert.match(layout, /const hoverExpanded = isDesktopLayout && !isPinnedDesktop && desktopHoverOpen/);
  assert.match(layout, /const isExpanded = isDesktopLayout \? \(isPinnedDesktop \|\| hoverExpanded\) : isSidebarOpen/);
  assert.match(layout, /\(isPinnedDesktop \|\| hoverExpanded\) \? 'xl:w-\[252px\]' : 'xl:w-\[64px\]'/);
  assert.match(layout, /isPinnedDesktop \? 'xl:pl-\[252px\]' : 'xl:pl-\[64px\]'/);
  assert.match(layout, /isPinnedDesktop \? 'xl:ml-\[252px\]' : 'xl:ml-\[64px\]'/);
  const animation = 'duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]';
  for (const property of ['transition-[padding]', 'xl:transition-[width]', 'transition-[margin]']) {
    assert.ok(layout.includes(`${property} ${animation}`));
  }
  assert.match(layout, /onClick=\{\(\) => isDesktopLayout \? togglePinDesktop\(\) : setSidebarOpen\(!isSidebarOpen\)\}/);
  assert.match(layout, /localStorage\.setItem\('gep_sidebar_pinned', String\(next\)\)/);
  assert.match(layout, /aria-expanded=\{isExpanded\}/);
});

test('AL D01 mobile drawer retains responsive visibility, Escape, swipe, overlay and first-tap navigation', () => {
  assert.match(layout, /!isDesktopLayout && isSidebarOpen && \(/);
  assert.match(layout, /className="fixed inset-0 z-40[^\n]*xl:hidden"/);
  assert.match(layout, /inert=\{!isDesktopLayout && !isSidebarOpen\}/);
  assert.match(layout, /if \(isDesktopLayout \|\| !isSidebarOpen\) return;/);
  assert.match(layout, /event\.key === 'Escape'/);
  assert.match(layout, /document\.addEventListener\('touchstart'/);
  assert.match(layout, /document\.addEventListener\('touchend'/);
  assert.match(layout, /const handleTabClick = \(id: string\) => \{\s*onTabChange\(id\);\s*setSidebarOpen\(false\);\s*\};/);
  assert.match(layout, /aria-label=\{item.label\}/);
  assert.match(layout, /title=\{!isExpanded \? item.label : undefined\}/);
  assert.match(layout, /aria-current=\{active \? 'page' : undefined\}/);
  assert.match(header, /onClick=\{onMenuToggle\}/);
  assert.match(header, /aria-expanded=\{Boolean\(mobileMenuOpen\)\}/);
});

test('AL D01 rendered navigation geometry and access state agree in collapsed desktop, pinned desktop and mobile', async () => {
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { AppLayout } = await import('../src/widgets/common/AppLayout.tsx');
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const render = (width: number, pinned: boolean, open: boolean) => {
    Object.defineProperty(globalThis, 'window', { configurable: true, value: { innerWidth: width } });
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: { getItem: () => String(pinned) },
    });
    return renderToStaticMarkup(React.createElement(AppLayout, {
      sidebarItems: [{ id: 'cleanup', label: 'Kelola Data Uji', icon: React.createElement('span') }],
      activeTab: 'cleanup', onTabChange: () => {}, header: React.createElement('div'),
      sidebarHeader: 'Fieldwork', isSidebarOpen: open,
      children: React.createElement('input', { type: 'checkbox' }),
    }));
  };
  try {
    const collapsed = render(1600, false, false);
    assert.match(collapsed, /<aside[^>]*xl:w-\[64px\]/);
    assert.match(collapsed, /<main[^>]*xl:ml-\[64px\]/);
    assert.match(collapsed, /aria-label="Perluas menu navigasi" aria-expanded="false"/);
    assert.match(collapsed, /aria-current="page" aria-label="Kelola Data Uji" title="Kelola Data Uji"/);
    assert.doesNotMatch(collapsed, /<aside[^>]* inert=/);
    assert.doesNotMatch(collapsed, /backdrop-blur/);
    const pinned = render(1600, true, false);
    assert.match(pinned, /<aside[^>]*xl:w-\[252px\]/);
    assert.match(pinned, /<main[^>]*xl:ml-\[252px\]/);
    assert.match(pinned, /aria-label="Ciutkan menu navigasi" aria-expanded="true"/);
    assert.doesNotMatch(pinned, /backdrop-blur/);
    // Resizing from an open mobile drawer to a collapsed desktop cannot leave an overlay.
    assert.doesNotMatch(render(1600, false, true), /backdrop-blur/);
    const mobileClosed = render(390, true, false);
    assert.match(mobileClosed, /<aside[^>]* inert=""/);
    assert.match(mobileClosed, /<aside[^>]*-translate-x-full/);
    assert.doesNotMatch(mobileClosed, /backdrop-blur/);
    const mobileOpen = render(390, false, true);
    assert.match(mobileOpen, /<aside[^>]*w-\[252px\][^>]*translate-x-0/);
    assert.doesNotMatch(mobileOpen, /<aside[^>]* inert=/);
    assert.match(mobileOpen, /backdrop-blur-\[1\.5px\] xl:hidden/);
    assert.match(mobileOpen, /aria-label="Tutup menu navigasi" aria-expanded="true"/);
  } finally {
    for (const [name, descriptor] of [['window', originalWindow], ['localStorage', originalStorage]] as const) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
  }
});
