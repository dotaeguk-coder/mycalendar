import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LanguageSelect } from './LanguageSelect';

describe('LanguageSelect', () => {
  it('세 언어를 각 언어 이름으로 보여 주고 현재 언어(한국어)가 선택되어 있다', () => {
    render(<LanguageSelect />);
    const select = screen.getByRole('combobox', { name: '언어' });
    expect(select).toHaveValue('ko');
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
      '한국어',
      'English',
      '日本語',
    ]);
  });

  it('바꾸면 onChange로 언어 코드를 넘긴다', () => {
    const onChange = vi.fn();
    render(<LanguageSelect onChange={onChange} />);
    fireEvent.change(screen.getByRole('combobox', { name: '언어' }), { target: { value: 'en' } });
    expect(onChange).toHaveBeenCalledWith('en');
  });
});
