class ImgInfo {
  constructor(imgInfo) {
    this.imgInfo = imgInfo;
  }
  
  get(mask) {
    return this.imgInfo & mask;
  }

  set(mask) {
    this.imgInfo |= mask;
  }

  unset(mask) {
    this.imgInfo &= 0xff ^ mask;
  }

  decodeType(mask) {
    return this.get(mask) === 0 ? 'jpg' : 'gif';
  }

  encodeType(mask, type) {
    if (type === 'jpg') {
      this.unset(mask);
    } else if (type === 'gif') {
      this.set(mask);
    } else {
      return false;
    }
    return true;
  }
}

class WorkImg extends ImgInfo {
  workListExt() {
    return this.decodeType(0x01);
  }
  
  setWorkListExt(type) {
    if (!this.encodeType(0x01, type)) {
      throw new Error(`Invalid type for work list: ${type}`);
    }
  }

  unrevealedWorkListExt() {
    return this.decodeType(0x02);
  }

  setUnrevealedWorkListExt(type) {
    if (!this.encodeType(0x02, type)) {
      throw new Error(`Invalid type for unrevealed work list: ${type}`);
    }
  }

  workExt() {
    return this.decodeType(0x04);
  }

  setWorkExt(type) {
    if (!this.encodeType(0x04, type)) {
      throw new Error(`Invalid type for work: ${type}`);
    }
  }

  hasUnrevealedProfile() {
    return this.get(0x08) !== 0;
  }

  unrevealedProfileExt() {
    return this.decodeType(0x10);
  }

  addUnrevealedProfile(type) {
    this.set(0x08);
    if (!this.encodeType(0x10, type)) {
      throw new Error(`Invalid type for unrevealed profile: ${type}`);
    }
  }

  removeUnrevealedProfile(type) {
    this.unset(0x08);
  }
}

class EditionImg extends ImgInfo {
  editionExt() {
    return this.decodeType(0x01);
  }
  
  setEditionExt(type) {
    if (!this.encodeType(0x01, type)) {
      throw new Error(`Invalid type for edition: ${type}`);
    }
  }

  hasProfile() {
    return this.get(0x02) !== 0;
  }

  profileExt() {
    return this.decodeType(0x04);
  }

  addProfile(type) {
    this.set(0x02);
    if (!this.encodeType(0x04, type)) {
      throw new Error(`Invalid type for profile: ${type}`);
    }
  }

  removeProfile(type) {
    this.unset(0x02);
  }
}

export { EditionImg, WorkImg };
