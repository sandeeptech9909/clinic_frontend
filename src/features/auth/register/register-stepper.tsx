import { Fragment } from "react";
import { STEPS, type RegisterStep } from "./register-model";

/** The four signup steps. The styles in auth-redesign.css expect spans and dividers as direct children. */
export function RegisterStepper({ step }: { step: RegisterStep }) {
  const current = STEPS.findIndex((item) => item.id === step);
  return (
    <div className="auth-stepper" role="group" aria-label={`Step ${current + 1} of ${STEPS.length}: ${STEPS[current]?.label}`}>
      {STEPS.map((item, index) => (
        <Fragment key={item.id}>
          {index > 0 ? <i aria-hidden="true" /> : null}
          <span className={index === current ? "is-active" : ""} aria-current={index === current ? "step" : undefined}>
            <b>{index < current ? "✓" : index + 1}</b>
            {item.label}
          </span>
        </Fragment>
      ))}
    </div>
  );
}
