import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { pwaOptions } from '../../pwa.config';
import viteConfig from '../../vite.config';

describe('PWA configuration', () => {
  const base = typeof viteConfig === 'object' && 'base' in viteConfig ? viteConfig.base : undefined;

  it('uses autoUpdate and automatic SW registration without devOptions', () => {
    expect(pwaOptions.registerType).toBe('autoUpdate');
    expect(pwaOptions.injectRegister).toBe('auto');
    expect(pwaOptions.devOptions).toBeUndefined();
  });

  it('enables pwaAssets config generation', () => {
    expect(pwaOptions.pwaAssets).toEqual({ config: true });
  });

  it('configures manifest fields consistently with vite base and index.html', () => {
    const manifest = pwaOptions.manifest;
    expect(manifest).toBeTruthy();
    if (!manifest || typeof manifest === 'boolean') {
      throw new Error('Expected manifest object in pwaOptions');
    }

    expect(manifest.name).toBe('Capital');
    expect(manifest.short_name).toBe('Capital');
    expect(typeof manifest.description).toBe('string');
    expect(manifest.description?.trim().length).toBeGreaterThan(0);
    expect(manifest.lang).toBe('pl');
    expect(manifest.display).toBe('standalone');

    expect(base).toBe('/Capital/');
    expect(manifest.start_url).toBe(base);
    expect(manifest.scope).toBe(base);

    expect(manifest.theme_color).toMatch(/^#[0-9a-fA-F]{6}$/);
    expect(manifest.background_color).toBe(manifest.theme_color);

    const indexHtml = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    const themeColorMatch = indexHtml.match(
      /<meta\s+name="theme-color"\s+content="([^"]+)"\s*\/?>/i,
    );
    expect(themeColorMatch?.[1]).toBe(manifest.theme_color);
  });

  it('configures workbox precaching and navigateFallback for /Capital/ without external runtimeCaching', () => {
    expect(pwaOptions.workbox?.globPatterns).toContain(
      '**/*.{js,css,html,svg,png,ico,webmanifest}',
    );
    expect(pwaOptions.workbox?.navigateFallback).toBe('/Capital/index.html');
    expect(pwaOptions.workbox?.runtimeCaching).toBeUndefined();
  });
});
