import { api } from "@/lib/api";
import type {
  CreateCoursePayload,
  CreateSchedulePayload,
  ScheduleCourse,
  ScheduleDetail,
  SchedulesListResponse,
  UpdateCoursePayload,
  UpdateSchedulePayload,
} from "./scheduleTypes";

export const schedulesApi = {
  async list(): Promise<SchedulesListResponse> {
    const { data } = await api.get<SchedulesListResponse>("/api/schedules");
    return data;
  },

  async getOne(scheduleId: string): Promise<ScheduleDetail> {
    const { data } = await api.get<{ schedule: ScheduleDetail }>(
      `/api/schedules/${encodeURIComponent(scheduleId)}`,
    );
    return data.schedule;
  },

  async createSchedule(payload: CreateSchedulePayload): Promise<ScheduleDetail> {
    const { data } = await api.post<{ schedule: ScheduleDetail }>(
      "/api/schedules",
      payload,
    );
    return data.schedule;
  },

  async updateSchedule(
    scheduleId: string,
    payload: UpdateSchedulePayload,
  ): Promise<ScheduleDetail> {
    const { data } = await api.patch<{ schedule: ScheduleDetail }>(
      `/api/schedules/${encodeURIComponent(scheduleId)}`,
      payload,
    );
    return data.schedule;
  },

  async deleteSchedule(scheduleId: string): Promise<{ deletedId: string }> {
    const { data } = await api.delete<{ deletedId: string }>(
      `/api/schedules/${encodeURIComponent(scheduleId)}`,
    );
    return data;
  },

  async createCourse(
    scheduleId: string,
    payload: CreateCoursePayload,
  ): Promise<{ course: ScheduleCourse; schedule: ScheduleDetail }> {
    const { data } = await api.post<{
      course: ScheduleCourse;
      schedule: ScheduleDetail;
    }>(`/api/schedules/${encodeURIComponent(scheduleId)}/courses`, payload);
    return data;
  },

  async updateCourse(
    scheduleId: string,
    courseId: string,
    payload: UpdateCoursePayload,
  ): Promise<{ course: ScheduleCourse; schedule: ScheduleDetail }> {
    const { data } = await api.patch<{
      course: ScheduleCourse;
      schedule: ScheduleDetail;
    }>(
      `/api/schedules/${encodeURIComponent(scheduleId)}/courses/${encodeURIComponent(courseId)}`,
      payload,
    );
    return data;
  },

  async deleteCourse(
    scheduleId: string,
    courseId: string,
  ): Promise<{ deletedId: string; schedule: ScheduleDetail }> {
    const { data } = await api.delete<{
      deletedId: string;
      schedule: ScheduleDetail;
    }>(
      `/api/schedules/${encodeURIComponent(scheduleId)}/courses/${encodeURIComponent(courseId)}`,
    );
    return data;
  },
};
