import type { BookPose } from './shelf'

export type Edition = {
  title: string
  author: string
  description: string
  label: string
  count: string
  cover: string
  novel?: {epub?:string}
  color: string
  from: BookPose
  home: () => BookPose
}
