import type { ComponentProps } from 'react'
import { Link } from 'react-router'
import styles from './Button.module.css'

type Variant = 'primary' | 'secondary' | 'quiet'
const classFor = (variant: Variant) => `${styles.button} ${styles[variant]}`

/** Il pulsante principale ha un suono suo (vedi audio/engine.ts); gli altri quello di tutti. */
const soundFor = (variant: Variant) => (variant === 'primary' ? 'primary' : 'tap')

type ButtonProps = ComponentProps<'button'> & { variant?: Variant }
export function Button({ variant = 'primary', type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={classFor(variant)} data-sound={soundFor(variant)} {...props} />
}

type LinkProps = Omit<ComponentProps<typeof Link>, 'className'> & { variant?: Variant }
export function ButtonLink({ variant = 'primary', ...props }: LinkProps) {
  return <Link className={classFor(variant)} data-sound={soundFor(variant)} {...props} />
}
