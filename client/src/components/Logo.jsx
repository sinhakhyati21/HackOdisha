export default function Logo() {
  // Two overlapping speech marks: teal (signed) and amber (spoken).
  return (
    <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M4 6a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v7a4 4 0 0 1-4 4h-7l-5 4v-4.3A4 4 0 0 1 4 13z" fill="#0b6e69" />
      <path d="M28 17a4 4 0 0 0-4-4H14a4 4 0 0 0-4 4v6a4 4 0 0 0 4 4h7l5 3.5v-3.8a4 4 0 0 0 2-3.7z" fill="#93550f" opacity="0.92" />
    </svg>
  );
}
