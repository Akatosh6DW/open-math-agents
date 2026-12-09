import OMAStatements.S_mo_106899
import Mathlib

open OMA.S_mo_106899

theorem OMA.solution : type_of% @OMA.S_mo_106899.main := by
  intro R _ n A B
  refine ⟨?_, ?_, ?_⟩
  · refine ⟨?_, fun p => by simp [liftA]⟩
    rintro ⟨i, r⟩ ⟨j, c⟩ h
    simp only [liftA]
    split_ifs with h1 h2 h3
    · rcases h with hlt | ⟨_, hlt⟩
      · exact absurd h1 (ne_of_gt hlt)
      · exact absurd h2 (ne_of_gt hlt)
    · rfl
    · rcases h with hlt | ⟨heq, _⟩
      · rcases h3 with ⟨hi, hj⟩
        subst hi; subst hj
        exact absurd hlt (by simp)
      · exact absurd heq h1
    · rfl
  · refine ⟨?_, fun p => by simp [liftB]⟩
    rintro ⟨i, r⟩ ⟨j, c⟩ h
    simp only [liftB]
    split_ifs with h1 h2 h3
    · rcases h with hlt | ⟨_, hlt⟩
      · exact absurd h1 (ne_of_gt hlt)
      · exact absurd h2 (ne_of_gt hlt)
    · rfl
    · rcases h with hlt | ⟨heq, _⟩
      · rcases h3 with ⟨hi, hj⟩
        subst hi; subst hj
        exact absurd hlt (by simp)
      · exact absurd heq h1
    · rfl
  · ext ⟨i, r⟩ ⟨j, c⟩
    rw [Matrix.mul_apply, Fintype.sum_prod_type, Fin.sum_univ_three]
    fin_cases i <;> fin_cases j <;> simp [liftA, liftB, Matrix.mul_apply]
