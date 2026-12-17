/** The collapsed header mark. Inline so `currentColor` follows the theme; an `<img>` would paint it black. */
export const MiniIcon = () => (
  <svg className="mini-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
    <defs>
      <mask id="vw-wheel-mask">
        <rect x="0" y="0" width="24" height="24" fill="white" />
        <rect x="0" y="0" width="16" height="16" rx="2.5" fill="black" />
      </mask>
      <mask id="vw-git-mask">
        <rect x="0" y="0" width="15" height="15" rx="1.5" fill="white" />
        <g transform="translate(-0.533, -0.828) scale(15.678)">
          <path d="M 0.434 0.310 L 0.434 0.822" stroke="black" strokeWidth="0.125" fill="none" />
          <path d="M -0.100 -0.164 L 0.748 0.594" stroke="black" strokeWidth="0.125" strokeLinecap="butt" fill="none" />
          <ellipse cx="0.434" cy="0.310" rx="0.124" ry="0.111" fill="black" stroke="none" />
          <ellipse cx="0.434" cy="0.822" rx="0.124" ry="0.111" fill="black" stroke="none" />
          <ellipse cx="0.748" cy="0.594" rx="0.124" ry="0.111" fill="black" stroke="none" />
        </g>
      </mask>
    </defs>
    <g mask="url(#vw-wheel-mask)">
      <path
        d="M 12 0.5 A 11.5 11.5 0 1 1 0.5 12"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <g stroke="currentColor" strokeWidth="0.6" strokeLinecap="round">
        <line x1="12.60" y1="10.96" x2="17.75" y2="2.04" />
        <line x1="13.04" y1="11.40" x2="21.96" y2="6.25" />
        <line x1="13.20" y1="12.00" x2="23.50" y2="12.00" />
        <line x1="13.04" y1="12.60" x2="21.96" y2="17.75" />
        <line x1="12.60" y1="13.04" x2="17.75" y2="21.96" />
        <line x1="12.00" y1="13.20" x2="12.00" y2="23.50" />
        <line x1="11.40" y1="13.04" x2="6.25" y2="21.96" />
        <line x1="10.96" y1="12.60" x2="2.04" y2="17.75" />
      </g>
    </g>
    <rect x="0" y="0" width="15" height="15" rx="1.5" fill="currentColor" mask="url(#vw-git-mask)" />
  </svg>
);
