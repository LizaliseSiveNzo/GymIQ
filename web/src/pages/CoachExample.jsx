import React, {useState} from 'react';

const questions = [
  ['What did I bench last time?', '60 kg for 8 reps. Your best set was 65 kg for 6.'],
  ['I only have dumbbells today.', 'Try a dumbbell floor press. Want to swap it in for bench press?'],
  ['Can you check my squat?', 'Turn on the camera and stand side-on so I can see your hips and knees.'],
];

export default function CoachExample() {
  const [index,setIndex] = useState(0);
  const [question,answer] = questions[index];
  return <aside className="gi-example" aria-label="Sample Live Coach conversation">
    <div className="gi-example-label">
      <span className="gi-wave" key={index} aria-hidden="true">
        {[8,15,24,13,19,10,5].map((h,i)=><i key={i} style={{height:h,animationDelay:i*85+'ms'}}/>)}
      </span>
      Live Coach · Example
      <button type="button" aria-label="Next example" onClick={()=>setIndex((index+1)%questions.length)}>
        <span>{index+1} / 3</span>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>
      </button>
    </div>
    <div key={question} aria-live="polite">
      <b>“{question}”</b>
      <div className="gi-answer">{answer}</div>
    </div>
  </aside>;
}
