"use client"

import { useCallback, useMemo } from "react"
import { useAccess } from "@/components/auth/access-provider"
import { useWorkspaceSettings } from "@/components/lab/workspace-settings"
import { validateNickname } from "@/lib/account-credentials"
import type { CardColorId } from "@/lib/id-card-colors"
import { squareProfilePhoto } from "@/lib/profile-photo"
import { createClient } from "@/utils/supabase/client"

/** Результат правки: текст ошибки для ученика или null, если всё сохранено. */
type Outcome = Promise<string | null>

export type IdCardEditor = {
  setCardColor: (id: CardColorId) => Outcome
  rename: (name: string) => Outcome
  setPhoto: (file: File) => Outcome
  removePhoto: () => Outcome
}

const SAVE_FAILED = "Не удалось сохранить. Проверьте подключение и попробуйте ещё раз."

/** Правки своей ID-карты: имя в профиле, фото и цвет в настройках рабочего места (идут на другие устройства). */
export function useIdCardEditor(): IdCardEditor {
  const access = useAccess()
  const { save } = useWorkspaceSettings()
  const { userId, updateProfile } = access

  const saveSetting = useCallback(
    async (patch: { cardColor?: string; profilePhoto?: string }): Outcome => {
      try {
        await save(patch)
        return null
      } catch {
        return SAVE_FAILED
      }
    },
    [save]
  )

  return useMemo(
    () => ({
      setCardColor: (id) => saveSetting({ cardColor: id }),
      removePhoto: () => saveSetting({ profilePhoto: "" }),
      async setPhoto(file) {
        try {
          return await saveSetting({ profilePhoto: await squareProfilePhoto(file) })
        } catch (error) {
          return error instanceof Error ? error.message : SAVE_FAILED
        }
      },
      async rename(name) {
        if (!userId) return "Войдите в аккаунт."
        let nickname: string
        try {
          nickname = validateNickname(name)
        } catch (error) {
          return error instanceof Error ? error.message : "Проверьте имя."
        }
        try {
          const { data, error } = await createClient().from("profiles").update({ nickname }).eq("id", userId).select("nickname").single()
          if (error || !data?.nickname) return "Не удалось сохранить имя. Попробуйте ещё раз."
          updateProfile({ nickname: data.nickname })
          return null
        } catch {
          return SAVE_FAILED
        }
      },
    }),
    [saveSetting, updateProfile, userId]
  )
}
