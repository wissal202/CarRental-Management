const iconPaths = {
  dashboard: 'M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z',
  clients: 'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m12-13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm2 5a4 4 0 0 1 4 4v4m-2-17a4 4 0 0 1 0 8',
  vehicles: 'M5 17h14l1.2-5.5a2 2 0 0 0-2-2.5H5.8a2 2 0 0 0-2 2.5L5 17Zm0 0v3m14-3v3M4 13h16M7 9l1-3h8l1 3M7.5 17h.01M16.5 17h.01',
  rental: 'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16m-10 4h4m-4 4h6',
  contract: 'M6 3h9l4 4v14H6zM14 3v5h5m-9 4h6m-6 4h6m-6 4h3',
  payment: 'M3 6h18v13H3zM3 10h18m-14 5h4m6 0h.01',
  settings: 'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm0-12v2m0 13v2m8.5-8.5h-2m-13 0h-2m14.51-6.01-1.42 1.42M5.41 18.59l-1.42 1.42m14.02 0-1.42-1.42M5.41 5.41 3.99 3.99',
  search: 'm20 20-4.5-4.5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z',
  bell: 'M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12h4',
  menu: 'M4 6h16M4 12h16M4 18h16',
  close: 'm6 6 12 12M18 6 6 18',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  chevron: 'm9 18 6-6-6-6',
  plus: 'M12 5v14m-7-7h14',
  filter: 'M4 6h16M7 12h10m-7 6h4',
  download: 'M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4',
  calendar: 'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16',
  refresh: 'M20 7v5h-5M4 17v-5h5m-4.2-3A8 8 0 0 1 18.2 6L20 12M4 12l1.8 6A8 8 0 0 0 19.2 15',
  dots: 'M5 12h.01M12 12h.01M19 12h.01',
  check: 'm5 12 4 4L19 6',
  clock: 'M12 8v4l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  trend: 'm3 17 6-6 4 4 8-8m-6 0h6v6',
  fuel: 'M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16m-11 0h11m-9-12h5m8 12V8l-3-3m3 6h-3',
  users: 'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m12-13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
}

export default function Icon({ name, size = 20, className = '' }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={iconPaths[name] || iconPaths.dashboard} />
    </svg>
  )
}
