import mongoose, { Schema, type Model } from 'mongoose';

const ConversationSchema = new Schema(
  {
    listingId: { type: String, index: true },
    listingTitle: { type: String, trim: true },
    listingImage: { type: String },
    bookingId: { type: String },
    participantIds: {
      type: [String],
      required: true,
      validate: {
        validator: (ids: string[]) => ids.length >= 2,
        message: 'A conversation requires at least 2 participants.',
      },
      index: true,
    },
    participants: [
      {
        id: { type: String, required: true },
        name: { type: String, required: true },
        verified: { type: Boolean, default: false },
        role: { type: String, required: true },
      },
    ],
    lastMessage: { type: String, default: '' },
    lastMessageAt: { type: String, required: true, index: true },
  },
  { timestamps: true }
);

ConversationSchema.index({ participantIds: 1, lastMessageAt: -1 });

const MessageSchema = new Schema(
  {
    conversationId: { type: String, required: [true, 'Conversation ID is required.'], index: true },
    senderId: { type: String, required: [true, 'Sender ID is required.'], index: true },
    senderName: { type: String, required: true, trim: true },
    text: {
      type: String,
      required: [true, 'Message text is required.'],
      trim: true,
      minlength: 1,
      maxlength: 1200,
    },
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);

MessageSchema.index({ conversationId: 1, createdAt: 1 });

export const ConversationModel: Model<unknown> =
  mongoose.models.Conversation || mongoose.model('Conversation', ConversationSchema);

export const MessageModel: Model<unknown> =
  mongoose.models.Message || mongoose.model('Message', MessageSchema);
