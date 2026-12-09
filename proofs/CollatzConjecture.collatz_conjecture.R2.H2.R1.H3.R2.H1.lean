import OMAReductions.R_CollatzConjecture_collatz_conjecture_R2_H2_R1_H3_R2

open CollatzConjecture

namespace OMA.P13Collatz

def coef (r : ℕ) : ℕ → ℕ
  | 0 => 4096
  | i + 1 => if collatzStep^[i] r % 2 = 0 then coef r i / 2 else 3 * coef r i

lemma step_even (x : ℕ) (h : x % 2 = 0) : collatzStep x = x / 2 := by
  simp [collatzStep, Nat.even_iff.mpr h]

lemma step_odd (x : ℕ) (h : x % 2 = 1) : collatzStep x = 3 * x + 1 := by
  have : ¬ Even x := by rw [Nat.even_iff]; omega
  simp [collatzStep, this]

lemma iter_affine (r t : ℕ) : ∀ i : ℕ, (∀ j < i, 2 ∣ coef r j) →
    collatzStep^[i] (4096 * t + r) = coef r i * t + collatzStep^[i] r := by
  intro i
  induction i with
  | zero => intro _; simp [coef]
  | succ i ih =>
    intro h
    have hc : 2 ∣ coef r i := h i (by omega)
    rw [Function.iterate_succ_apply', Function.iterate_succ_apply',
      ih (fun j hj => h j (by omega))]
    simp only [coef]
    obtain ⟨c, hc'⟩ := hc
    rw [hc']
    have hm : 2 * c * t = 2 * (c * t) := by ring
    rcases Nat.mod_two_eq_zero_or_one (collatzStep^[i] r) with he | he
    · rw [if_pos he, step_even _ he, hm, step_even _ (by omega)]
      have : 2 * c / 2 = c := by omega
      rw [this]
      omega
    · rw [if_neg (by omega), step_odd _ he, hm, step_odd _ (by omega)]
      ring

lemma parity_eq (r t i : ℕ) (h : ∀ j ≤ i, 2 ∣ coef r j) :
    collatzStep^[i] (4096 * t + r) % 2 = collatzStep^[i] r % 2 := by
  rw [iter_affine r t i (fun j hj => h j (by omega))]
  obtain ⟨c, hc⟩ := h i le_rfl
  rw [hc, mul_assoc]
  omega

def good (r : ℕ) : Prop :=
  (∀ j < 19, 2 ∣ coef r j) ∧
    ((Finset.range 19).filter (fun i => collatzStep^[i] r % 2 = 0)).card = 12

lemma all_good : ∀ r ∈ ([231, 383, 463, 615, 879, 935, 1019, 1087, 1231, 1435, 1647, 1703, 1787, 1823, 1855, 2031, 2203, 2239, 2351, 2587, 2591, 2907, 2975, 3119, 3143, 3295, 3559, 3675, 3911, 4063] : List ℕ), good r := by
  unfold good
  decide +kernel

end OMA.P13Collatz

open OMA.P13Collatz in
theorem OMA.solution : OMA.R_CollatzConjecture_collatz_conjecture_R2_H2_R1_H3_R2.H1 := by
  intro n hn
  obtain ⟨h1, h2⟩ := all_good _ hn
  refine ⟨19, by norm_num, le_rfl, ?_⟩
  have hn' : n = 4096 * (n / 4096) + n % 4096 := (Nat.div_add_mod n 4096).symm
  have hf : (Finset.range 19).filter (fun i => collatzStep^[i] n % 2 = 0) =
      (Finset.range 19).filter (fun i => collatzStep^[i] (n % 4096) % 2 = 0) := by
    apply Finset.filter_congr
    intro i hi
    rw [Finset.mem_range] at hi
    conv_lhs => rw [hn']
    rw [parity_eq _ _ _ (fun j hj => h1 j (by omega))]
  rw [hf, h2]
  norm_num
