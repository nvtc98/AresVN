/** Lỗi có lời giải thích an toàn để hiện cho người dùng. */
export class CommunityError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
