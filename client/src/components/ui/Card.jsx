export function Card({ variant = 'white', className = '', children, ...props }) {
  return (
    <div className={`card card--${variant} ${className}`.trim()} {...props}>
      {children}
    </div>
  );
}
