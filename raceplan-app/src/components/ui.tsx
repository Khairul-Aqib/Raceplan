import type { ReactNode, InputHTMLAttributes, SelectHTMLAttributes } from 'react';

export function Card({ children, id, className = '', style }: { children: ReactNode; id?: string; className?: string; style?: React.CSSProperties }) {
  return (
    <div className={`card ${className}`.trim()} id={id} style={style}>
      {children}
    </div>
  );
}

export const Eyebrow = ({ children }: { children: ReactNode }) => <div className="eyebrow">{children}</div>;

export function Field({ label, hint, children, htmlFor }: { label: ReactNode; hint?: ReactNode; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="field">
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {hint ? <div className="hint">{hint}</div> : null}
    </div>
  );
}

export function TextField({ label, hint, id, ...rest }: { label: ReactNode; hint?: ReactNode; id?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      <input id={id} {...rest} />
    </Field>
  );
}

export function SelectField({ label, hint, id, children, ...rest }: { label: ReactNode; hint?: ReactNode; id?: string; children: ReactNode } & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      <select id={id} {...rest}>
        {children}
      </select>
    </Field>
  );
}

export const Metric = ({ value, label }: { value: ReactNode; label: string }) => (
  <div className="metric">
    <strong>{value}</strong>
    <span>{label}</span>
  </div>
);

export const Notice = ({ children, style }: { children: ReactNode; style?: React.CSSProperties }) => (
  <div className="notice" style={style}>
    {children}
  </div>
);
