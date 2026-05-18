import { 
  collection, 
  addDoc, 
  deleteDoc, 
  doc, 
  query, 
  onSnapshot, 
  serverTimestamp,
  getDocs,
  where
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { Channel, UserFavorite, CloudRecording } from '../types';

export const toggleFavorite = async (channel: Channel, isFavorite: boolean) => {
  if (!auth.currentUser) return;
  const userId = auth.currentUser.uid;
  const favoritesRef = collection(db, 'users', userId, 'favorites');

  if (isFavorite) {
    // Remove from favorites
    const q = query(favoritesRef, where('channelId', '==', channel.id));
    const snapshot = await getDocs(q);
    snapshot.forEach(async (document) => {
      await deleteDoc(doc(db, 'users', userId, 'favorites', document.id));
    });
  } else {
    // Add to favorites
    await addDoc(favoritesRef, {
      userId,
      channelId: channel.id,
      name: channel.name,
      logo: channel.logo || '',
      url: channel.url,
      createdAt: serverTimestamp(),
    });
  }
};

export const subscribeToFavorites = (callback: (favorites: UserFavorite[]) => void) => {
  if (!auth.currentUser) return () => {};
  const userId = auth.currentUser.uid;
  const favoritesRef = collection(db, 'users', userId, 'favorites');

  return onSnapshot(favoritesRef, (snapshot) => {
    const favorites = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    })) as UserFavorite[];
    callback(favorites);
  });
};

export const subscribeToRecordings = (callback: (recordings: CloudRecording[]) => void) => {
  if (!auth.currentUser) return () => {};
  const userId = auth.currentUser.uid;
  const recordingsRef = collection(db, 'users', userId, 'recordings');

  return onSnapshot(recordingsRef, (snapshot) => {
    const recordings = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
      startTime: doc.data().startTime?.toDate?.() || new Date()
    })) as CloudRecording[];
    callback(recordings);
  });
};

export const addRecording = async (channel: Channel, programTitle: string) => {
  if (!auth.currentUser) return;
  const userId = auth.currentUser.uid;
  const recordingsRef = collection(db, 'users', userId, 'recordings');

  await addDoc(recordingsRef, {
    userId,
    channelName: channel.name,
    programTitle,
    streamUrl: channel.url,
    thumbnail: channel.logo || '',
    startTime: serverTimestamp(),
    status: 'scheduled',
    createdAt: serverTimestamp(),
  });
};
