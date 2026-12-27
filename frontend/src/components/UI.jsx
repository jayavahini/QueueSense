import {Link} from 'react-router-dom';
export function Button({children,to,onClick,variant='primary',className='',type='button',disabled=false}) {const cls=`btn btn-${variant} ${className}`;return to?<Link className={cls} to={to}>{children}</Link>:<button type={type} className={cls} onClick={onClick} disabled={disabled}>{children}</button>}
export function Card({children,className='',id}){return <div id={id} className={`card ${className}`}>{children}</div>}
export function SectionTitle({eyebrow,title,desc,center=false}){return <div className={`section-title ${center?'center':''}`}>{eyebrow&&<span className="eyebrow">{eyebrow}</span>}<h2>{title}</h2>{desc&&<p>{desc}</p>}</div>}
export function Field({label,error,...props}){return <label className="field"><span>{label}</span><input {...props}/>{error&&<small className="error">{error}</small>}</label>}
export function SelectField({label,children,...props}){return <label className="field"><span>{label}</span><select {...props}>{children}</select></label>}
export function StatusBadge({children,tone='green'}){return <span className={`badge badge-${tone}`}>{children}</span>}
