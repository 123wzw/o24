import { generateHash } from '@hft/types';
import { MerkleProof } from './types';

export class MerkleTree {
  private leaves: string[];
  private tree: string[][];

  constructor(leaves: string[] = []) {
    this.leaves = leaves.map(leaf => generateHash(leaf));
    this.tree = this.buildTree(this.leaves);
  }

  private buildTree(leaves: string[]): string[][] {
    const tree: string[][] = [leaves];
    let currentLevel = leaves;

    while (currentLevel.length > 1) {
      const nextLevel: string[] = [];
      for (let i = 0; i < currentLevel.length; i += 2) {
        const left = currentLevel[i];
        const right = i + 1 < currentLevel.length ? currentLevel[i + 1] : left;
        const parent = generateHash(left + right);
        nextLevel.push(parent);
      }
      tree.push(nextLevel);
      currentLevel = nextLevel;
    }

    return tree;
  }

  getRoot(): string {
    if (this.tree.length === 0 || this.tree[this.tree.length - 1].length === 0) {
      return generateHash('');
    }
    return this.tree[this.tree.length - 1][0];
  }

  getProof(index: number): MerkleProof {
    if (index < 0 || index >= this.leaves.length) {
      throw new Error('Invalid leaf index');
    }

    const siblings: string[] = [];
    let currentIndex = index;

    for (let level = 0; level < this.tree.length - 1; level++) {
      const levelNodes = this.tree[level];
      const isRight = currentIndex % 2 === 1;
      const siblingIndex = isRight ? currentIndex - 1 : currentIndex + 1;
      
      if (siblingIndex < levelNodes.length) {
        siblings.push(levelNodes[siblingIndex]);
      } else {
        siblings.push(levelNodes[currentIndex]);
      }
      
      currentIndex = Math.floor(currentIndex / 2);
    }

    return {
      leaf: this.leaves[index],
      siblings,
      root: this.getRoot()
    };
  }

  static verifyProof(proof: MerkleProof): boolean {
    let current = proof.leaf;
    for (const sibling of proof.siblings) {
      current = generateHash(current + sibling);
    }
    return current === proof.root;
  }

  addLeaf(leaf: string): void {
    this.leaves.push(generateHash(leaf));
    this.tree = this.buildTree(this.leaves);
  }

  getLeaves(): string[] {
    return [...this.leaves];
  }

  size(): number {
    return this.leaves.length;
  }
}
