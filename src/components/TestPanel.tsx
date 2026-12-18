export function TestPanel({ lessonLabel, onClose }: { lessonLabel: string; onClose: () => void }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="test-icon">📝</div>
        <h2>Test: {lessonLabel}</h2>
        <p className="muted">The test mode is coming next. It will check your answers and mark them right or wrong.</p>
        <button className="btn primary wide" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}
