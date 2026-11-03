import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LocalStorage } from './local-storage';

describe('LocalStorage', () => {
  const KEY = 'wuwa-echo-sim.test';
  afterEach(() => localStorage.removeItem(KEY));

  function storageOn(platform: 'browser' | 'server'): LocalStorage {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: platform }] });
    return TestBed.inject(LocalStorage);
  }

  it('round-trips a JSON value in the browser', () => {
    const storage = storageOn('browser');
    storage.write(KEY, { n: 1 });
    expect(storage.read(KEY, (raw) => raw as { n: number })).toEqual({ n: 1 });
  });

  it('reads null for a missing or malformed value', () => {
    const storage = storageOn('browser');
    expect(storage.read(KEY, (raw) => raw)).toBeNull();
    localStorage.setItem(KEY, '{"n":');
    expect(storage.read(KEY, (raw) => raw)).toBeNull();
  });

  it('touches nothing on the server', () => {
    localStorage.setItem(KEY, '{"n":1}');
    const storage = storageOn('server');
    expect(storage.read(KEY, (raw) => raw)).toBeNull();
    storage.write(KEY, { n: 2 });
    expect(localStorage.getItem(KEY)).toBe('{"n":1}');
  });
});
