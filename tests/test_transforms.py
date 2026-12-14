"""TDD gate: D4 group laws, tensor contract and normalization range."""

from __future__ import annotations

import numpy as np
import pytest

from src.data.transforms import (
    D4_OPS,
    DihedralD4,
    apply_dihedral,
    dihedral_group_closure,
    get_transforms,
    unnormalize,
)


def test_d4_has_eight_elements():
    assert len(D4_OPS) == 8
    probe = np.arange(16).reshape(4, 4, 1)
    outputs = {apply_dihedral(probe, i).tobytes() for i in range(8)}
    assert len(outputs) == 8, "D4 elements must be distinct"


def test_d4_group_closure():
    table = dihedral_group_closure()
    assert table.shape == (8, 8)
    for row in table:
        assert sorted(row.tolist()) == list(range(8)), "each row is a permutation of the group"


def test_d4_every_element_is_an_involution_or_has_order_four():
    probe = np.arange(16).reshape(4, 4, 1)
    for op in range(8):
        once = apply_dihedral(probe, op)
        twice = apply_dihedral(once, op)
        four = apply_dihedral(apply_dihedral(twice, op), op)
        assert np.array_equal(twice, probe) or np.array_equal(four, probe), D4_OPS[op]


def test_d4_preserves_shape_and_dtype():
    image = (np.random.default_rng(0).random((64, 64, 3)) * 255).astype(np.uint8)
    for op in range(8):
        out = apply_dihedral(image, op)
        assert out.shape == image.shape
        assert out.dtype == image.dtype


def test_rotations_are_exact_permutations():
    image = np.arange(6).reshape(2, 3)
    rot180 = apply_dihedral(image, "rot180")
    assert np.array_equal(rot180, np.rot90(image, 2))
    flipped = apply_dihedral(image, "flip_h")
    assert np.array_equal(flipped, image[:, ::-1])


def test_transforms_output_tensor_contract():
    torch = pytest.importorskip("torch")
    image = (np.random.default_rng(1).random((64, 64, 3)) * 255).astype(np.uint8)
    from PIL import Image

    pil = Image.fromarray(image)
    for is_train in (True, False):
        tensor = get_transforms(224, is_train=is_train)(pil)
        assert isinstance(tensor, torch.Tensor)
        assert tensor.shape == (3, 224, 224)
        assert tensor.dtype == torch.float32
        assert torch.isfinite(tensor).all()


def test_normalization_roundtrip_is_in_range():
    pytest.importorskip("torch")
    from PIL import Image

    image = (np.random.default_rng(2).random((64, 64, 3)) * 255).astype(np.uint8)
    tensor = get_transforms(224, is_train=False)(Image.fromarray(image))
    restored = unnormalize(tensor.numpy())
    assert restored.shape == (3, 224, 224)
    assert restored.min() >= 0.0 and restored.max() <= 1.0


def test_eval_transform_is_deterministic():
    torch = pytest.importorskip("torch")
    from PIL import Image

    image = (np.random.default_rng(3).random((64, 64, 3)) * 255).astype(np.uint8)
    transform = get_transforms(224, is_train=False)
    a = transform(Image.fromarray(image))
    b = transform(Image.fromarray(image))
    assert torch.equal(a, b)


def test_dihedral_wrapper_reproducible_with_seed():
    rng_image = (np.random.default_rng(4).random((16, 16, 3)) * 255).astype(np.uint8)
    from PIL import Image

    pil = Image.fromarray(rng_image)
    a = DihedralD4(p=1.0, seed=9)(pil)
    b = DihedralD4(p=1.0, seed=9)(pil)
    assert np.array_equal(np.asarray(a), np.asarray(b))


def test_dihedral_p_zero_is_identity():
    from PIL import Image

    image = (np.random.default_rng(5).random((16, 16, 3)) * 255).astype(np.uint8)
    out = DihedralD4(p=0.0, seed=1)(Image.fromarray(image))
    assert np.array_equal(np.asarray(out), image)


def test_unknown_operation_rejected():
    with pytest.raises(ValueError):
        apply_dihedral(np.zeros((4, 4, 3)), "shear")
