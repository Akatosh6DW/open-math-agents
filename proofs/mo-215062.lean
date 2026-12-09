import OMAStatements.S_mo_215062
import Mathlib

theorem OMA.solution : type_of% @OMA.S_mo_215062.main := by
  intro T S N k
  classical
  set Ω := {x : Fin k → Finset (Fin T ⊕ Fin S) // ∀ t, (x t).card = N}
  set miss : Ω → Finset (Fin T) := fun x =>
    Finset.univ.filter fun j => ∀ t, Sum.inl j ∉ x.1 t
  have hcard_good : (Nat.card {x : Fin k → Finset (Fin T ⊕ Fin S) // OMA.S_mo_215062.Good T S N k x} : ℤ) =
      ∑ x : Ω, if miss x = ∅ then (1 : ℤ) else 0 := by
    have heq : {x : Fin k → Finset (Fin T ⊕ Fin S) // OMA.S_mo_215062.Good T S N k x} ≃
        {x : Ω // miss x = ∅} :=
      { toFun := fun ⟨x, h1, h2⟩ => ⟨⟨x, h1⟩, by
          ext j
          simp only [miss, Finset.mem_filter, Finset.mem_univ, true_and, Finset.notMem_empty,
            iff_false, not_forall, not_not]
          exact h2 j⟩
        invFun := fun ⟨⟨x, h1⟩, hm⟩ => ⟨x, h1, fun j => by
          have hj : j ∉ miss ⟨x, h1⟩ := by rw [hm]; simp
          simp only [miss, Finset.mem_filter, Finset.mem_univ, true_and, not_forall, not_not] at hj
          exact hj⟩
        left_inv := fun ⟨_, _, _⟩ => rfl
        right_inv := fun ⟨⟨_, _⟩, _⟩ => rfl }
    rw [Nat.card_congr heq, Nat.card_eq_fintype_card, Fintype.card_subtype,
      Finset.card_filter, Nat.cast_sum]
    refine Finset.sum_congr rfl fun x _ => by split_ifs <;> simp
  have hie : ∀ x : Ω, (if miss x = ∅ then (1 : ℤ) else 0) =
      ∑ I : Finset (Fin T), if I ⊆ miss x then (-1 : ℤ) ^ I.card else 0 := by
    intro x
    rw [← Finset.sum_filter]
    have hfilt : Finset.univ.filter (fun I : Finset (Fin T) => I ⊆ miss x) = (miss x).powerset := by
      ext I; simp [Finset.mem_powerset]
    rw [hfilt]
    simpa using (Finset.sum_powerset_neg_one_pow_card (x := miss x)).symm
  rw [hcard_good]
  simp_rw [hie]
  rw [Finset.sum_comm]
  have hcount : ∀ I : Finset (Fin T),
      (∑ x : Ω, if I ⊆ miss x then (-1 : ℤ) ^ I.card else 0) =
      (-1 : ℤ) ^ I.card * ((T - I.card + S).choose N : ℤ) ^ k := by
    intro I
    rw [← Finset.sum_filter, Finset.sum_const, nsmul_eq_mul, mul_comm]
    congr 1
    set U : Finset (Fin T ⊕ Fin S) :=
      Finset.univ.filter fun u => ∀ j ∈ I, u ≠ Sum.inl j
    have hUcard : U.card = T - I.card + S := by
      have hdisj : Disjoint U (I.image Sum.inl) := by
        rw [Finset.disjoint_left]
        intro u hu hi
        rcases Finset.mem_image.mp hi with ⟨j, hj, rfl⟩
        exact (Finset.mem_filter.mp hu).2 j hj rfl
      have hunion : U ∪ I.image Sum.inl = Finset.univ := by
        ext u
        simp only [U, Finset.mem_union, Finset.mem_filter, Finset.mem_univ, true_and,
          Finset.mem_image, iff_true]
        by_cases h : ∃ j ∈ I, Sum.inl j = u
        · exact Or.inr h
        · left; intro j hj heq; exact h ⟨j, hj, heq.symm⟩
      have hsum : U.card + (I.image (Sum.inl (β := Fin S))).card = Fintype.card (Fin T ⊕ Fin S) := by
        rw [← Finset.card_union_of_disjoint hdisj, hunion, Finset.card_univ]
      have himg : (I.image (Sum.inl (β := Fin S))).card = I.card :=
        Finset.card_image_of_injective I (Sum.inl_injective (β := Fin S))
      have hI_le : I.card ≤ T := by
        simpa using Finset.card_le_univ I
      rw [himg, Fintype.card_sum, Fintype.card_fin, Fintype.card_fin] at hsum
      omega
    have heq_sub : {x : Ω // I ⊆ miss x} ≃ (Fin k → {s : Finset (Fin T ⊕ Fin S) // s ∈ U.powersetCard N}) :=
      { toFun := fun ⟨⟨x, hx⟩, hI⟩ t => ⟨x t, Finset.mem_powersetCard.mpr ⟨fun u hu => by
          simp only [U, Finset.mem_filter, Finset.mem_univ, true_and]
          intro j hj heq
          subst heq
          exact (Finset.mem_filter.mp (hI hj)).2 t hu, hx t⟩⟩
        invFun := fun f => ⟨⟨fun t => (f t).1, fun t => (Finset.mem_powersetCard.mp (f t).2).2⟩,
          fun j hj => by
            simp only [miss, Finset.mem_filter, Finset.mem_univ, true_and]
            intro t hmem
            have hU := (Finset.mem_powersetCard.mp (f t).2).1 hmem
            exact (Finset.mem_filter.mp hU).2 j hj rfl⟩
        left_inv := fun ⟨⟨_, _⟩, _⟩ => rfl
        right_inv := fun _ => rfl }
    have hcard_eq : (Finset.univ.filter fun x : Ω => I ⊆ miss x).card =
        (T - I.card + S).choose N ^ k := by
      rw [← Fintype.card_subtype, Fintype.card_congr heq_sub, Fintype.card_fun,
        Fintype.card_coe, Finset.card_powersetCard, hUcard, Fintype.card_fin]
    exact_mod_cast hcard_eq
  simp_rw [hcount]
  have hgroup : (∑ I : Finset (Fin T), (-1 : ℤ) ^ I.card * ((T - I.card + S).choose N : ℤ) ^ k) =
      ∑ i ∈ Finset.range (T + 1),
        ∑ I ∈ (Finset.univ : Finset (Fin T)).powersetCard i,
          (-1 : ℤ) ^ i * ((T - i + S).choose N : ℤ) ^ k := by
    have hpart : (Finset.univ : Finset (Finset (Fin T))) =
        (Finset.range (T + 1)).biUnion fun i => (Finset.univ : Finset (Fin T)).powersetCard i := by
      ext I
      simp only [Finset.mem_univ, Finset.mem_biUnion, Finset.mem_range, Finset.mem_powersetCard,
        Finset.subset_univ, true_and, true_iff]
      refine ⟨I.card, ?_, rfl⟩
      have : I.card ≤ T := by simpa using Finset.card_le_univ I
      omega
    have hdisj : Set.PairwiseDisjoint (Finset.range (T + 1) : Set ℕ)
        (fun i => (Finset.univ : Finset (Fin T)).powersetCard i) := by
      intro i _ j _ hij
      rw [Function.onFun, Finset.disjoint_left]
      intro I hI hJ
      exact hij ((Finset.mem_powersetCard.mp hI).2.symm.trans (Finset.mem_powersetCard.mp hJ).2)
    conv_lhs => rw [hpart]
    rw [Finset.sum_biUnion hdisj]
    refine Finset.sum_congr rfl fun i _ => Finset.sum_congr rfl fun I hI => ?_
    rw [(Finset.mem_powersetCard.mp hI).2]
  rw [hgroup]
  refine Finset.sum_congr rfl fun i _ => ?_
  rw [Finset.sum_const, Finset.card_powersetCard, Finset.card_univ, Fintype.card_fin, nsmul_eq_mul]
  ring
