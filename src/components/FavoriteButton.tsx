"use client";

import { useActionState } from "react";

import {
  type FavoriteState,
  setReceivedDiaryFavorite,
} from "@/app/received/actions";

type FavoriteButtonProps = {
  exchangeId: string;
  initialFavorite: boolean;
};

const initialFavoriteState: FavoriteState = {
  status: "idle",
  message: "",
  favorite: false,
};

export function FavoriteButton({
  exchangeId,
  initialFavorite,
}: FavoriteButtonProps) {
  const [state, formAction, isPending] = useActionState(
    setReceivedDiaryFavorite,
    {
      ...initialFavoriteState,
      favorite: initialFavorite,
    },
  );
  const favorite = state.favorite;

  return (
    <form className="favorite-form" action={formAction}>
      <input name="exchangeId" type="hidden" value={exchangeId} />
      <input name="favorite" type="hidden" value={String(!favorite)} />
      <button
        aria-pressed={favorite}
        className={`favorite-button${favorite ? " is-selected" : ""}`}
        disabled={isPending}
        type="submit"
      >
        <span aria-hidden="true">{favorite ? "★" : "☆"}</span>
        {isPending
          ? "変更中..."
          : favorite
            ? "お気に入り済み"
            : "お気に入りに保存"}
      </button>
      <span
        aria-live="polite"
        className={
          state.status === "error" ? "favorite-error" : "favorite-message"
        }
      >
        {state.message}
      </span>
    </form>
  );
}
