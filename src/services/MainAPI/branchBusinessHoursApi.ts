import { BaseApi } from './baseApi'
import type { ApiResponse, BranchBusinessHour } from '@/types/common'
export type { BranchBusinessHour } from '@/types/common'
class Api extends BaseApi { getHours(id:number):Promise<ApiResponse<BranchBusinessHour[]>>{return this.get(`/branches/${id}/business-hours`)} save(id:number,v:BranchBusinessHour[]):Promise<ApiResponse<BranchBusinessHour[]>>{return this.put(`/branches/${id}/business-hours`,v)} }
export const branchBusinessHoursApi=new Api()
