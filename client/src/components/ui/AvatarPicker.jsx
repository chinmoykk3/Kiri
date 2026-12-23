export const AVATAR_OPTIONS = Array.from({ length: 30 }, (_, idx) => {
  const num = String(idx + 1).padStart(2, '0');
  return {
    id: num,
    url: `/avatars/avatar-${num}.svg`,
    label: `Avatar ${idx + 1}`,
  };
});

export function AvatarPicker({ value, onChange }) {
  return (
    <div className="stack-sm">
      <div className="avatar-picker-header">
        <span className="mono-meta">Choose an avatar</span>
        {value && (
          <button type="button" className="avatar-clear-btn mono-meta" onClick={() => onChange('')}>
            Clear
          </button>
        )}
      </div>

      <div className="avatar-picker-grid" role="group" aria-label="Store avatar options">
        {AVATAR_OPTIONS.map((option) => {
          const selected = value === option.url;
          return (
            <button
              key={option.id}
              type="button"
              className={`avatar-option ${selected ? 'avatar-option--selected' : ''}`}
              aria-label={option.label}
              aria-pressed={selected}
              onClick={() => onChange(option.url)}
            >
              <img src={option.url} alt="" className="avatar-img" loading="lazy" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
