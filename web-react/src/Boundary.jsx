import { Component } from 'react';

// 에러 경계: 화면 한 부분이 에러 나도 앱 전체가 하얗게 되지 않게 그 부분만 대체 화면으로 바꿈.
// 같은 자리에 새 데이터로 다시 그리면(rev가 바뀌면) 자동으로 다시 시도함.
const seen = new Set();
export function reportError(err, where) {
  try {
    const msg = String((err && err.message) || err).slice(0, 300);
    const key = where + '|' + msg;
    if (seen.has(key)) return;
    seen.add(key);
    console.error('[gia-react]', where, err);
    window.dispatchEvent(new CustomEvent('gia:error', { detail: { where, msg, stack: String((err && err.stack) || '').slice(0, 1500) } }));
  } catch (_) {
    /* 보고 실패는 무시 */
  }
}

export class Boundary extends Component {
  constructor(p) {
    super(p);
    this.state = { err: null, rev: p.rev };
  }
  static getDerivedStateFromError(err) {
    return { err };
  }
  static getDerivedStateFromProps(p, s) {
    return p.rev !== s.rev ? { err: null, rev: p.rev } : null;
  }
  componentDidCatch(err) {
    reportError(err, this.props.where || 'root');
  }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div
        role="alert"
        style={{ padding: '28px 20px', textAlign: 'center', color: 'var(--sub, #888)', fontSize: 'calc(14px*var(--fz,1))', lineHeight: 1.6 }}
      >
        <div>이 부분을 불러오지 못했어요.</div>
        <button
          type="button"
          onClick={() => this.setState({ err: null })}
          style={{
            marginTop: 10,
            padding: '8px 16px',
            borderRadius: 999,
            border: '1px solid var(--line, #ddd)',
            background: 'transparent',
            color: 'inherit',
            fontSize: 'calc(14px*var(--fz,1))',
          }}
        >
          다시 시도
        </button>
      </div>
    );
  }
}
