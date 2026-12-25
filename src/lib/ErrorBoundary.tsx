import { Component, type ReactNode } from 'react';

/** Một lỗi bất ngờ thì báo cho người học biết thay vì để trang trắng. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="page">
        <h1>Trang gặp lỗi</h1>
        <p>Bộ thẻ và tiến độ đã lưu vẫn còn trong trình duyệt này.</p>
        <a className="back" href="#/" onClick={() => setTimeout(() => location.reload())}>Tải lại từ trang chủ</a>
      </main>
    );
  }
}
