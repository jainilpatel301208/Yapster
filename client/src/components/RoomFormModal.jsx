import { useEffect, useState } from 'react';
import { AlertCircle, Globe, Hash, Loader2, Lock, X } from 'lucide-react';
import { normalizeRoomSlug, validateRoomForm } from '../utils/validation';

export default function RoomFormModal({
  isOpen,
  mode = 'create',
  initialRoom = null,
  onClose,
  onSubmit,
}) {
  const isEdit = mode === 'edit';

  const [name, setName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [topic, setTopic] = useState('');
  const [description, setDescription] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);

  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setName(initialRoom?.name || '');
    setDisplayName(initialRoom?.displayName || '');
    setTopic(initialRoom?.topic || '');
    setDescription(initialRoom?.description || '');
    setIsPrivate(Boolean(initialRoom?.isPrivate));
    setFieldErrors({});
    setServerError('');
    setIsSubmitting(false);
  }, [isOpen, initialRoom, mode]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const slugPreview = normalizeRoomSlug(name);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError('');

    const errors = validateRoomForm(
      { name, displayName, topic, description },
      { isEdit }
    );
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = isEdit
        ? {
            displayName: displayName.trim(),
            topic: topic.trim(),
            description: description.trim(),
            isPrivate,
          }
        : {
            name: slugPreview,
            displayName: displayName.trim() || undefined,
            topic: topic.trim() || undefined,
            description: description.trim() || undefined,
            isPrivate,
          };

      await onSubmit(payload);
    } catch (err) {
      setServerError(
        err.message ||
          (isEdit ? 'Unable to update room settings.' : 'Unable to create room.')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div
        className="modal-dialog card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="room-modal-title"
      >
        <div className="modal-header">
          <div>
            <h2 id="room-modal-title" className="modal-title">
              {isEdit ? `Edit #${initialRoom?.name}` : 'Create a New Yap Room'}
            </h2>
            <p className="field-hint">
              {isEdit
                ? 'Update room display name, topic, description, or squad privacy.'
                : 'Spin up a channel for your squad to collaborate and chat.'}
            </p>
          </div>

          <button
            type="button"
            className="btn btn-ghost modal-close-btn"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close modal"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {serverError ? (
          <div className="alert alert-error" role="alert">
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
            <span>{serverError}</span>
          </div>
        ) : null}

        <form className="form-stack" onSubmit={handleSubmit} noValidate>
          {!isEdit ? (
            <div className="field">
              <label htmlFor="room-name-input" className="field-label">
                Room Slug *
              </label>
              <div className="input-wrap">
                <span className="input-icon" aria-hidden="true">
                  <Hash size={16} />
                </span>
                <input
                  id="room-name-input"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. dev-squad or placement-2026"
                  className={`input has-left-icon${fieldErrors.name ? ' input-error' : ''}`}
                  maxLength={40}
                  aria-invalid={Boolean(fieldErrors.name)}
                  aria-describedby={fieldErrors.name ? 'room-name-error' : 'room-name-hint'}
                />
              </div>
              {fieldErrors.name ? (
                <span id="room-name-error" className="field-error">
                  {fieldErrors.name}
                </span>
              ) : (
                <span id="room-name-hint" className="field-hint">
                  Slug preview: <span className="mono">#{slugPreview || 'room-name'}</span> (2–40 chars)
                </span>
              )}
            </div>
          ) : (
            <div className="field">
              <span className="field-label">Room Slug</span>
              <div className="room-slug-readonly mono">
                <Hash size={15} aria-hidden="true" />
                <span>{initialRoom?.name}</span>
              </div>
            </div>
          )}

          <div className="field">
            <label htmlFor="room-display-name-input" className="field-label">
              Display Name
            </label>
            <input
              id="room-display-name-input"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Dev Squad"
              className={`input${fieldErrors.displayName ? ' input-error' : ''}`}
              maxLength={50}
              aria-invalid={Boolean(fieldErrors.displayName)}
            />
            {fieldErrors.displayName ? (
              <span className="field-error">{fieldErrors.displayName}</span>
            ) : (
              <span className="field-hint">Optional friendly title (max 50 characters).</span>
            )}
          </div>

          <div className="field">
            <label htmlFor="room-topic-input" className="field-label">
              Active Topic
            </label>
            <input
              id="room-topic-input"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. Hackathons, React, Node.js, and PR reviews"
              className={`input${fieldErrors.topic ? ' input-error' : ''}`}
              maxLength={120}
              aria-invalid={Boolean(fieldErrors.topic)}
            />
            {fieldErrors.topic ? (
              <span className="field-error">{fieldErrors.topic}</span>
            ) : null}
          </div>

          <div className="field">
            <label htmlFor="room-description-input" className="field-label">
              Description
            </label>
            <textarea
              id="room-description-input"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What is this room about?"
              className={`input textarea${fieldErrors.description ? ' input-error' : ''}`}
              maxLength={250}
              aria-invalid={Boolean(fieldErrors.description)}
            />
            <div className="field-meta-row">
              {fieldErrors.description ? (
                <span className="field-error">{fieldErrors.description}</span>
              ) : (
                <span className="field-hint">Optional room summary</span>
              )}
              <span className="field-hint">{description.trim().length}/250</span>
            </div>
          </div>

          <div className="field">
            <span className="field-label">Privacy</span>
            <div className="privacy-toggle-grid" role="radiogroup" aria-label="Room privacy">
              <button
                type="button"
                role="radio"
                aria-checked={!isPrivate}
                onClick={() => setIsPrivate(false)}
                className={`privacy-option${!isPrivate ? ' privacy-option--active' : ''}`}
              >
                <Globe size={16} aria-hidden="true" />
                <div>
                  <strong>Public</strong>
                  <span>Visible to all signed-in yappers</span>
                </div>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={isPrivate}
                onClick={() => setIsPrivate(true)}
                className={`privacy-option${isPrivate ? ' privacy-option--active' : ''}`}
              >
                <Lock size={16} aria-hidden="true" />
                <div>
                  <strong>Squad Only</strong>
                  <span>Restricted to room members</span>
                </div>
              </button>
            </div>
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 size={16} className="spin" aria-hidden="true" />
                  <span>{isEdit ? 'Saving Changes…' : 'Creating Room…'}</span>
                </>
              ) : (
                <span>{isEdit ? 'Save Changes' : 'Create Room'}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
