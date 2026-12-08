import type { components } from './schema'

type S = components['schemas']

export type User = S['User']
export type Role = S['RoleEnum']
export type Lead = S['Lead']
export type LeadMoveRequest = S['LeadMoveRequest']
export type StageSummary = S['StageSummary']
export type Stage = S['Stage']
export type Pipeline = S['Pipeline']
export type Contact = S['Contact']
export type Note = S['Note']
export type Task = S['Task']
export type TaskCreateRequest = S['TaskCreateRequest']
export type TaskCounts = S['TaskCounts']
export type TaskType = S['TaskType']
export type Feed = S['Feed']
export type FeedItem = S['FeedItem']
export type Chessboard = S['Chessboard']
export type ChessUnit = S['ChessUnit']
export type Building = S['Building']
export type Project = S['Project']
export type ReferenceItem = S['ReferenceItem']
export type UserRef = S['UserRef']
export type DuePreset = S['DuePresetEnum']
export type LeadState = S['StateEnum']

export interface Paginated<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

/** /api/leads/{id}/feed/ dagi "event" elementining data qismi (sxemada umumiy obyekt). */
export interface LeadEvent {
  id: number
  kind: string
  kind_display: string
  actor: UserRef | null
  data: Record<string, unknown>
  created_at: string
}

export type Dashboard = S['Dashboard']
export type StaffRow = S['StaffRow']
export type DashboardPeriod = 'today' | 'yesterday' | 'week' | 'month' | 'custom'

export type SalesPlan = S['SalesPlan']
export type SalesPlanRequest = S['SalesPlanRequest']
export type Call = S['Call']
export type Booking = S['Booking']
export type Sale = S['Sale']
export type Meeting = S['Meeting']
export type DaySlots = S['DaySlots']
export type WorkSchedule = S['WorkSchedule']
export type DayOff = S['DayOff']
export type Notification = S['Notification']
export type TelegramLink = S['TelegramLink']
export type CompanySettings = S['CompanySettings']
export type CustomField = S['CustomField']
export type Tag = S['Tag']
export type DistributionStatus = S['DistributionStatus']
export type LeadForm = S['LeadForm']
export type MetaPage = S['MetaPage']
export type MetaLead = S['MetaLead']
export type Apartment = S['Apartment']
export type Installment = S['Installment']
export type ImportResult = S['ImportResult']
export type Contract = S['Contract']
export type ContractCreateRequest = S['ContractCreateRequest']
export type ScheduleItem = S['ScheduleItem']
export type Payment = S['Payment']
export type ContractTemplate = S['ContractTemplate']
export type Placeholder = S['Placeholder']

/** Contract.totals (sxemada umumiy obyekt). */
export interface ContractTotals {
  paid: string
  pending: string
  remaining: string
  overdue: string
  next_due_date: string | null
  next_due_amount: string | null
}
