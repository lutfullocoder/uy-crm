import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** shadcn: Tailwind klasslarini birlashtiradi (ziddiyatlisi oxirgisi bilan almashadi). */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
