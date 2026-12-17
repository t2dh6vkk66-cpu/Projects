import { lessonById } from '../data/lessons';
import { LessonFigure } from './figures';
import { IconClose } from './icons';

export function LessonCard({ id, onClose }: { id: string; onClose: () => void }) {
  const lesson = lessonById(id);
  if (!lesson) return null;
  return (
    <article class="sheet lesson" onClick={(e) => e.stopPropagation()}>
      <button class="sheet-close" onClick={onClose} aria-label="Fermer">
        <IconClose />
      </button>
      <div class="eyebrow">Carnet de l’ingénieur</div>
      <h2>{lesson.title}</h2>
      <div class="lesson-figure">
        <LessonFigure id={lesson.id} />
      </div>
      {lesson.body.map((p, i) => (
        <p key={i}>{p}</p>
      ))}
      <div class="takeaway">
        <b>À retenir</b>
        <span>{lesson.takeaway}</span>
      </div>
      {lesson.didYouKnow && (
        <div class="did-you-know">
          <b>Le savais-tu ?</b>
          <span>{lesson.didYouKnow}</span>
        </div>
      )}
    </article>
  );
}
