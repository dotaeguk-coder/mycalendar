import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Recurrence } from '../api/types';
import * as en from './labels.en';
import * as ja from './labels.ja';
import * as ko from './labels.ko';
import { changeLang, readLang } from './lang';

const DICTS = { en, ja };

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  vi.resetModules();
  vi.unstubAllGlobals();
});

describe('i18n 사전', () => {
  it.each(Object.entries(DICTS))(
    '%s 사전은 한국어와 같은 키를 가지고 빈 문구가 없다',
    (_, dict) => {
      expect(Object.keys(dict).sort()).toEqual(Object.keys(ko).sort());
      expect(Object.keys(dict.MESSAGES).sort()).toEqual(Object.keys(ko.MESSAGES).sort());
      for (const v of Object.values(dict.MESSAGES)) expect(v.trim()).not.toBe('');
      expect(dict.WEEKDAY_LABEL).toHaveLength(7);
    },
  );

  it('영어 날짜·건수 문구', () => {
    expect(en.monthTitle('2026-12')).toBe('Dec 2026');
    expect(en.dayTitle('2026-12-10')).toBe('Thu, Dec 10');
    expect(en.weekTitle('2026-12-06', '2026-12-12')).toBe('Dec 6 – Dec 12');
    expect(en.scheduleCountText(1)).toBe('1 schedule');
    expect(en.dayCellLabel('2026-12-10', 2)).toBe('Thu, Dec 10, 2 schedules');
    expect(en.moreCountText(3)).toBe('+3');
    expect(en.moreHintText(3)).toBe('Show 3 more');
    expect(en.receivedBadgeLabel(2)).toBe('2 received requests');
    const r: Recurrence = { frequency: 'MONTHLY', until: '2027-06-30' };
    expect(en.recurrenceText(r)).toBe('Monthly · until 2027-06-30');
    expect(en.recurrenceText({ ...r, until: null })).toBe('Monthly · Never ends');
  });

  it('일본어 날짜·건수 문구', () => {
    expect(ja.monthTitle('2026-12')).toBe('2026年12月');
    expect(ja.dayTitle('2026-12-10')).toBe('12月10日（木）');
    expect(ja.weekTitle('2026-12-06', '2026-12-12')).toBe('12月6日 ～ 12月12日');
    expect(ja.dayCellLabel('2026-12-10', 2)).toBe('12月10日（木）、予定2件');
    expect(ja.moreCountText(3)).toBe('+3件');
    expect(ja.moreHintText(3)).toBe('予定をあと3件表示');
    expect(ja.receivedBadgeLabel(2)).toBe('受信したリクエスト2件');
    const r: Recurrence = { frequency: 'WEEKLY', until: '2027-06-30' };
    expect(ja.recurrenceText(r)).toBe('毎週 · 2027-06-30まで');
    expect(ja.recurrenceText({ ...r, until: null })).toBe('毎週 · 無期限');
  });

  it('한국어 받은 요청 배지 문구', () => {
    expect(ko.receivedBadgeLabel(2)).toBe('받은 요청 2건');
  });
});

describe('언어 선택', () => {
  it('저장된 값이 없거나 모르는 값이면 한국어', () => {
    expect(readLang()).toBe('ko');
    localStorage.setItem('lang', 'fr');
    expect(readLang()).toBe('ko');
  });

  it('저장된 en·ja를 읽는다', () => {
    localStorage.setItem('lang', 'en');
    expect(readLang()).toBe('en');
    localStorage.setItem('lang', 'ja');
    expect(readLang()).toBe('ja');
  });

  it('storage 접근이 막혀 있으면 한국어', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readLang()).toBe('ko');
  });

  it('changeLang은 선택을 저장하고 새로고침한다', () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    changeLang('ja');
    expect(localStorage.getItem('lang')).toBe('ja');
    expect(reload).toHaveBeenCalledOnce();
  });

  it('영어를 고르면 labels가 영어 사전을 내보낸다', async () => {
    localStorage.setItem('lang', 'en');
    const labels = await import('./labels');
    expect(labels.MESSAGES.LOGIN).toBe('Log in');
    expect(labels.ERROR_MESSAGES.USER_NOT_FOUND).toBe('This login ID does not exist.');
  });

  it('영어에서는 서버 오류를 코드별 번역으로, 모르는 코드는 서버 문구로 보여 준다', async () => {
    localStorage.setItem('lang', 'en');
    const { apiFetch, ApiError } = await import('../api/client');
    const body = (code: string) =>
      new Response(JSON.stringify({ error: { code, message: '서버 문구' } }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(body('VALIDATION_ERROR'))
        .mockResolvedValueOnce(body('NEW_CODE')),
    );
    await expect(apiFetch('/x', { auth: false })).rejects.toMatchObject({
      message: 'Please check your input.',
    });
    const err = await apiFetch('/x', { auth: false }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as Error).message).toBe('서버 문구');
  });
});
