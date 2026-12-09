import type { StateCreator } from 'zustand'
import {
  apiAddTeamMember,
  apiAssignProjectToTeam,
  apiCreateTeam,
  apiDeleteTeam,
  apiErrorMessage,
  apiRemoveTeamMember,
  apiUnassignProjectFromTeam,
} from '../../lib/api'
import { mapTeam } from '../mappers'
import type { Team } from '../models'
import type { TaskResult } from '../contracts'
import { parseId } from '../ids'
import type { AppState } from '../state'

export interface TeamsSlice {
  teams: Team[]

  // Teams
  addTeam: (name: string) => Promise<TaskResult>
  deleteTeam: (teamId: string) => Promise<TaskResult>
  addMemberToTeam: (teamId: string, memberId: string) => Promise<TaskResult>
  removeMemberFromTeam: (teamId: string, memberId: string) => Promise<TaskResult>
  assignProjectToTeam: (teamId: string, projectId: string) => Promise<TaskResult>
  unassignProjectFromTeam: (teamId: string, projectId: string) => Promise<TaskResult>
}

export const createTeamsSlice: StateCreator<AppState, [], [], TeamsSlice> = (set) => {
  const replaceTeam = (apiTeam: Parameters<typeof mapTeam>[0]) => {
    const team = mapTeam(apiTeam)
    set((state) => ({
      teams: state.teams.some((item) => item.id === team.id)
        ? state.teams.map((item) => item.id === team.id ? team : item)
        : [...state.teams, team],
      syncError: null,
    }))
  }

  const handleFailure = (err: unknown, fallback: string): TaskResult => {
    const error = apiErrorMessage(err, fallback)
    set({ syncError: error })
    return { ok: false, error }
  }

  return {
    teams: [],

    addTeam: async (name) => {
      try {
        const team = mapTeam(await apiCreateTeam(name))
        set((state) => ({ teams: [...state.teams, team], syncError: null }))
        return { ok: true }
      } catch (err) {
        return handleFailure(err, 'Failed to create team')
      }
    },

    deleteTeam: async (teamId) => {
      try {
        await apiDeleteTeam(parseId(teamId))
        set((state) => ({
          teams: state.teams.filter((team) => team.id !== teamId),
          syncError: null,
        }))
        return { ok: true }
      } catch (err) {
        return handleFailure(err, 'Failed to delete team')
      }
    },

    addMemberToTeam: async (teamId, memberId) => {
      try {
        replaceTeam(await apiAddTeamMember(parseId(teamId), parseId(memberId)))
        return { ok: true }
      } catch (err) {
        return handleFailure(err, 'Failed to add team member')
      }
    },

    removeMemberFromTeam: async (teamId, memberId) => {
      try {
        replaceTeam(await apiRemoveTeamMember(parseId(teamId), parseId(memberId)))
        return { ok: true }
      } catch (err) {
        return handleFailure(err, 'Failed to remove team member')
      }
    },

    assignProjectToTeam: async (teamId, projectId) => {
      try {
        replaceTeam(await apiAssignProjectToTeam(parseId(teamId), parseId(projectId)))
        return { ok: true }
      } catch (err) {
        return handleFailure(err, 'Failed to assign project')
      }
    },

    unassignProjectFromTeam: async (teamId, projectId) => {
      try {
        replaceTeam(await apiUnassignProjectFromTeam(parseId(teamId), parseId(projectId)))
        return { ok: true }
      } catch (err) {
        return handleFailure(err, 'Failed to unassign project')
      }
    },
  }
}
