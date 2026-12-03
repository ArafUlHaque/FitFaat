import { IconBarbell } from "@tabler/icons-react";
import { useState } from "react";
import { Link } from "react-router";
import HeartToggle from "./HeartToggle.jsx";
import Pill from "./Pill.jsx";

/**
 * Exercise Card (Figma 62:288): a library result or favourite.
 * The card links to the exercise. The heart sits on top as its own button, not inside
 * the link, so each control does one thing for keyboard and screen-reader users.
 *
 *   <ExerciseCard exercise={exercise} to="/exercises/73" saved onToggleSaved={toggle} />
 */
export default function ExerciseCard({ exercise, to, linkState, saved, onToggleSaved, toggleDisabled }) {
  const { name, imageUrl, muscles = [], equipment = [] } = exercise;
  // wger hosts the images; if one fails to load, show the barbell instead of an empty box.
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <article className="chunky relative flex flex-1 flex-col rounded-[20px] border-ink bg-canvas">
      <Link to={to} state={linkState} className="flex flex-1 flex-col rounded-[18px]">
        <div className="flex h-[140px] items-center justify-center overflow-hidden rounded-t-[18px] border-b-2 border-ink bg-lime-pale">
          {imageUrl && !imageFailed ? (
            // "multiply" lets wger's white image backgrounds take the card's pale lime.
            <img
              src={imageUrl}
              alt=""
              loading="lazy"
              onError={() => setImageFailed(true)}
              className="size-full object-contain p-3 mix-blend-multiply"
            />
          ) : (
            <IconBarbell size={40} stroke={2} className="text-lime-ink" aria-hidden="true" />
          )}
        </div>
        <div className="flex flex-col items-start gap-2 p-4">
          <h2 className="pr-2 text-h3 text-primary">{name}</h2>
          {muscles[0] && <Pill colour="lime">{muscles[0]}</Pill>}
          {equipment.length > 0 && <p className="text-body-s text-body">{equipment.join(" · ")}</p>}
        </div>
      </Link>
      {onToggleSaved && (
        <HeartToggle
          saved={saved}
          label={`Save ${name} to favourites`}
          onClick={onToggleSaved}
          disabled={toggleDisabled}
          className="absolute top-3 right-3"
        />
      )}
    </article>
  );
}
