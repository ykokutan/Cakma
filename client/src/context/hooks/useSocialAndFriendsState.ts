import { useCallback, useState } from 'react';
import type { Socket } from 'socket.io-client';
import type { FriendRequest, FriendUser } from '../../types';

export function useSocialAndFriendsState(socket: Socket | null) {
  const [friends, setFriends] = useState<FriendUser[]>([]);
  const [incomingFriendRequests, setIncomingFriendRequests] = useState<FriendRequest[]>([]);
  const [outgoingFriendRequests, setOutgoingFriendRequests] = useState<FriendRequest[]>([]);

  const fetchFriendsData = useCallback(() => {
    socket?.emit('get_friends_data');
  }, [socket]);

  const sendFriendRequest = useCallback(
    (targetUsername: string): Promise<{ success: boolean; message?: string; error?: string }> => {
      return new Promise((resolve) => {
        if (!socket) return resolve({ success: false, error: 'Sunucuya bağlı değil.' });
        let answered = false;
        const timer = setTimeout(() => {
          if (!answered) {
            answered = true;
            resolve({ success: false, error: 'İşlem zaman aşımına uğradı.' });
          }
        }, 5000);

        socket.emit('send_friend_request', { targetUsername });
        socket.once(
          'friend_request_response',
          (res: { success: boolean; message?: string; error?: string }) => {
            if (answered) return;
            answered = true;
            clearTimeout(timer);
            resolve(res);
          }
        );
      });
    },
    [socket]
  );

  const acceptFriendRequest = useCallback(
    (requestId: string) => {
      socket?.emit('accept_friend_request', { requestId });
    },
    [socket]
  );

  const declineFriendRequest = useCallback(
    (requestId: string) => {
      socket?.emit('decline_friend_request', { requestId });
    },
    [socket]
  );

  const cancelFriendRequest = useCallback(
    (requestId: string) => {
      socket?.emit('cancel_friend_request', { requestId });
    },
    [socket]
  );

  const removeFriend = useCallback(
    (targetUsername: string) => {
      socket?.emit('remove_friend', { targetUsername });
    },
    [socket]
  );

  return {
    friends,
    setFriends,
    incomingFriendRequests,
    setIncomingFriendRequests,
    outgoingFriendRequests,
    setOutgoingFriendRequests,
    fetchFriendsData,
    sendFriendRequest,
    acceptFriendRequest,
    declineFriendRequest,
    cancelFriendRequest,
    removeFriend,
  };
}
