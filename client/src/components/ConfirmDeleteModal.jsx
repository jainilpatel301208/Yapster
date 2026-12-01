import { useEffect, useState } from 'react';
import { AlertCircle, AlertTriangle, Loader2, Trash2, X } from 'lucide-react';

export default function ConfirmDeleteModal({
  isOpen,
  room,
  onClose,
  onConfirm,
}) {
  const [error, setError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setIsDeleting(false);
  }, [isOpen, room]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isDeleting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isDeleting, onClose]);

  if (!isOpen || !room) return null;

  const handleConfirm = async () => {
    setError('');
    setIsDeleting(true);
    try {
      await onConfirm(room);
    } catch (err) {
      setError(err.message || 'Unable to delete room.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isDeleting) {
          onClose();
        }
      }}
    >
      <div
        className="modal-dialog modal-dialog--sm card"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-modal-title"
        aria-describedby="delete-modal-desc"
      >
        <div className="modal-header">
          <div className="danger-title-row">
            <span className="danger-icon-badge" aria-hidden="true">
              <AlertTriangle size={18} />
            </span>
            <h2 id="delete-modal-title" className="modal-title">
              Delete #{room.name}?
            </h2>
          </div>

          <button
            type="button"
            className="btn btn-ghost modal-close-btn"
            onClick={onClose}
            disabled={isDeleting}
            aria-label="Close confirmation dialog"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <p id="delete-modal-desc" className="empty-state-copy" style={{ textAlign: 'left', maxWidth: 'none' }}>
          This permanently deletes <strong style={{ color: 'var(--color-text)' }}>#{room.name}</strong>{' '}
          ({room.displayName || room.name}). This action cannot be undone.
        </p>

        {error ? (
          <div className="alert alert-error" role="alert">
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
            disabled={isDeleting}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={handleConfirm}
            disabled={isDeleting}
          >
            {isDeleting ? (
              <>
                <Loader2 size={16} className="spin" aria-hidden="true" />
                <span>Deleting…</span>
              </>
            ) : (
              <>
                <Trash2 size={16} aria-hidden="true" />
                <span>Delete Room</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
