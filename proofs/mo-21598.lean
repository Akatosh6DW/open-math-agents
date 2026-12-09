import OMAStatements.S_mo_21598

namespace OMA.S_mo_21598

private lemma re_sq_add_im_sq_eq_one (u : UnitCircle) :
    u.1.re ^ 2 + u.1.im ^ 2 = 1 := by
  have h1 : Complex.normSq u.1 = ‖u.1‖ ^ 2 := (Complex.sq_norm u.1).symm
  rw [u.2, one_pow, Complex.normSq_apply] at h1
  linarith [sq u.1.re, sq u.1.im]

private lemma re_add_one_nonneg (u : UnitCircle) : 0 ≤ u.1.re + 1 := by
  have h := re_sq_add_im_sq_eq_one u
  nlinarith [sq_nonneg u.1.im, sq_nonneg (u.1.re + 1)]

private noncomputable def phi (p : UnitCircle × UnitCircle) : Horn :=
  ⟨(((p.1.1.re + 1 : ℝ) : ℂ) * p.2.1, p.1.1.im), by
    have hnn := re_add_one_nonneg p.1
    have hnorm : ‖(((p.1.1.re + 1 : ℝ) : ℂ) * p.2.1)‖ = p.1.1.re + 1 := by
      rw [norm_mul, Complex.norm_real, Real.norm_of_nonneg hnn, p.2.2, mul_one]
    rw [hnorm, add_sub_cancel_right]
    exact re_sq_add_im_sq_eq_one p.1⟩

private lemma phi_respects {p q : UnitCircle × UnitCircle} (h : collapse.r p q) :
    phi p = phi q := by
  rcases h with ⟨h1, hre | h2⟩
  · ext
    · dsimp only [phi]
      have hre2 : q.1.1.re = -1 := by rw [← h1]; exact hre
      rw [hre, hre2]
      norm_num
    · dsimp only [phi]
      rw [h1]
  · rw [Prod.ext h1 h2]

private lemma continuous_phi : Continuous phi := by
  refine Continuous.subtype_mk ?_ _
  refine Continuous.prodMk ?_ ?_
  · have h1 : Continuous (fun p : UnitCircle × UnitCircle => ((p.1.1.re + 1 : ℝ) : ℂ)) :=
      Complex.continuous_ofReal.comp
        ((Complex.continuous_re.comp (continuous_subtype_val.comp continuous_fst)).add continuous_const)
    exact h1.mul (continuous_subtype_val.comp continuous_snd)
  · exact Complex.continuous_im.comp (continuous_subtype_val.comp continuous_fst)

private lemma compactSpace_unitCircle : CompactSpace UnitCircle := by
  have heq : {z : ℂ | ‖z‖ = 1} = Metric.sphere (0 : ℂ) 1 := by
    ext z; simp
  rw [← isCompact_univ_iff]
  have hcomp : IsCompact ({z : ℂ | ‖z‖ = 1}) := by
    rw [heq]; exact isCompact_sphere 0 1
  exact isCompact_iff_isCompact_univ.mp hcomp

private lemma w_main : Nonempty (Quotient collapse ≃ₜ Horn) := by
  have : CompactSpace UnitCircle := compactSpace_unitCircle
  let f : Quotient collapse → Horn := Quotient.lift phi fun _ _ h => phi_respects h
  have hf_cont : Continuous f := continuous_quot_lift _ continuous_phi
  have hf_inj : Function.Injective f := by
    intro a b hab
    refine Quotient.inductionOn₂ a b (fun p q hpq => ?_) hab
    apply Quotient.sound
    have h1 : (((p.1.1.re + 1 : ℝ) : ℂ) * p.2.1) = (((q.1.1.re + 1 : ℝ) : ℂ) * q.2.1) :=
      congrArg (fun x : Horn => x.1.1) hpq
    have h2 : p.1.1.im = q.1.1.im := congrArg (fun x : Horn => x.1.2) hpq
    have hre : p.1.1.re = q.1.1.re := by
      have hn := congrArg (fun z : ℂ => ‖z‖) h1
      rw [norm_mul, norm_mul, Complex.norm_real, Complex.norm_real,
        Real.norm_of_nonneg (re_add_one_nonneg p.1),
        Real.norm_of_nonneg (re_add_one_nonneg q.1), p.2.2, q.2.2, mul_one, mul_one] at hn
      linarith
    have hu : p.1 = q.1 := Subtype.ext (Complex.ext hre h2)
    refine ⟨hu, ?_⟩
    by_cases hneg : p.1.1.re = -1
    · exact Or.inl hneg
    · right
      have hne_real : p.1.1.re + 1 ≠ 0 := by
        intro h0; exact hneg (by linarith)
      have hne_c : ((p.1.1.re + 1 : ℝ) : ℂ) ≠ 0 := Complex.ofReal_ne_zero.mpr hne_real
      rw [← hre] at h1
      exact Subtype.ext (mul_left_cancel₀ hne_c h1)
  have hf_surj : Function.Surjective f := by
    rintro ⟨⟨z, y⟩, hzy⟩
    let u_c : ℂ := ⟨‖z‖ - 1, y⟩
    have hu_norm : ‖u_c‖ = 1 := by
      have hsq : ‖u_c‖ ^ 2 = 1 := by
        rw [Complex.sq_norm, Complex.normSq_apply]
        dsimp only [u_c]
        linarith [sq (‖z‖ - 1), sq y]
      have hnn : 0 ≤ ‖u_c‖ := norm_nonneg _
      nlinarith
    let u : UnitCircle := ⟨u_c, hu_norm⟩
    by_cases hz : z = 0
    · refine ⟨Quotient.mk collapse (u, ⟨1, by simp⟩), ?_⟩
      apply Subtype.ext
      apply Prod.ext
      · change (((‖z‖ - 1 + 1 : ℝ) : ℂ) * 1) = z
        rw [hz]; simp
      · rfl
    · have hzn : ‖z‖ ≠ 0 := norm_ne_zero_iff.mpr hz
      have hzc : ((‖z‖ : ℝ) : ℂ) ≠ 0 := Complex.ofReal_ne_zero.mpr hzn
      let v_c : ℂ := z / ((‖z‖ : ℝ) : ℂ)
      have hv_norm : ‖v_c‖ = 1 := by
        dsimp only [v_c]
        rw [norm_div, Complex.norm_real, Real.norm_of_nonneg (norm_nonneg z), div_self hzn]
      refine ⟨Quotient.mk collapse (u, ⟨v_c, hv_norm⟩), ?_⟩
      apply Subtype.ext
      apply Prod.ext
      · change (((‖z‖ - 1 + 1 : ℝ) : ℂ) * (z / ((‖z‖ : ℝ) : ℂ))) = z
        rw [sub_add_cancel, mul_div_cancel₀ _ hzc]
      · rfl
  exact ⟨hf_cont.homeoOfEquivCompactToT2 (f := Equiv.ofBijective f ⟨hf_inj, hf_surj⟩)⟩

end OMA.S_mo_21598

theorem OMA.solution : type_of% @OMA.S_mo_21598.main := OMA.S_mo_21598.w_main
